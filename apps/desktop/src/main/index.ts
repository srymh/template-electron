// ほかのどの処理よりも先に読み込む
import './bridge-launch-guard'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BrowserWindow, app, dialog, session } from 'electron'

import { registerIpc } from '@your-app-name/api/main'

import type { AppRuntime } from './app/app-runtime'
import { createApiFeature } from './app/create-api-feature'
import { createAppRuntime } from './app/create-app-runtime'
import { startApp } from './app/startApp'
import { getAppIconPath, resolveStorageRootOverride } from './infra/paths'
import {
  registerCustomProtocol,
  registerCustomProtocolPrivileges,
} from './infra/registerCustomProtocol'
import { ApiContextRegistry } from './ipc/context-registry'
import { createTitleBarOverlay } from './windows/create-title-bar-overlay'
import { createWindow, recommendedSecureOptions } from './windows/createWindow'
import { applyPermissionPolicy } from './windows/permission-policy'

/** __dirname の代替 */
const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** 開発時の Vite dev server URL */
const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL

// -----------------------------------------------------------------------------
// app 準備前の処理

registerCustomProtocolPrivileges()

// -----------------------------------------------------------------------------
// app 起動処理

// 二重に起動しない（2 つのアプリが同じ DB に書くのを防ぐ）。2 つ目は 1 つ目を前に出して終わる。
// 検証で保存先を差し替えたときは DB が別なので、ふだんのアプリと並べて動かせるようにロックしない。
if (!resolveStorageRootOverride(process.env) && !app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

app.on('second-instance', () => {
  const win = BrowserWindow.getAllWindows()[0]
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.focus()
})

const apiContexts = new ApiContextRegistry()

// Electron は、入口のモジュールの評価（トップレベルの await を含む）が終わるまで ready にならない。
// 起動準備の中で ready を待てるように（ダイアログの表示など）、トップレベルでは待たずに ready の後で始める。
// ready より前に必要な処理（scheme の宣言、二重起動の防止、open-url の受け取りなど）は、この上に書く。
void app
  .whenReady()
  .then(async () => {
    const appRuntime = await createAppRuntime({
      dirname: __dirname,
      devServerUrl: VITE_DEV_SERVER_URL,
    })
    const apiFeature = createApiFeature({ appRuntime })

    await startApp({
      appRuntime,
      beforeOpenMainWindow,
      openMainWindow: ({ appRuntime }) => openMainWindow({ appRuntime, apiFeature }),
    })
  })
  .catch((error: unknown) => {
    console.error('[app] 起動できませんでした:', error)
    dialog.showErrorBox(
      'アプリを起動できませんでした',
      error instanceof Error ? error.message : String(error),
    )
    app.exit(1)
  })

/** メインウィンドウを開く前に、protocol・権限・IPC を登録する。 */
function beforeOpenMainWindow({ appRuntime }: { appRuntime: AppRuntime }) {
  // カスタムプロトコルの登録
  registerCustomProtocol(appRuntime.appAssetRoots, {
    onInternalError: (error, context) => {
      appRuntime.logger.error('[app-asset] provider failed:', context, error)
    },
  })

  // アプリ以外の画面（埋め込んだ外部サイトなど）からの権限の要求を拒否する
  applyPermissionPolicy(session.defaultSession, {
    allowedDevOrigin: appRuntime.allowedDevOrigin,
    rendererRootUrl: appRuntime.rendererRootUrl,
  })

  // IPC登録（window が load して renderer が invoke する前に必ず登録しておく）
  registerIpc({
    getContext: (webContents) => {
      return apiContexts.getOrThrow(webContents)
    },
    cache: appRuntime.registerIpcCache,
  })
}

function openMainWindow({
  appRuntime,
  apiFeature,
}: {
  appRuntime: AppRuntime
  apiFeature: ReturnType<typeof createApiFeature>
}) {
  let unregisterWindow: (() => void) | null = null
  let unregisterWindowContext: (() => void) | null = null

  createWindow(
    async (win) => {
      // Debug
      appRuntime.logger.info('-------------------------------------------------------------')
      appRuntime.logger.info('appRuntime.devServerUrl    :', appRuntime.devServerUrl)
      appRuntime.logger.info('appRuntime.rendererRootUrl :', appRuntime.rendererRootUrl)
      appRuntime.logger.info('appRuntime.paths.indexHtmlPath :', appRuntime.paths.indexHtmlPath)
      appRuntime.logger.info('-------------------------------------------------------------')

      if (appRuntime.devServerUrl) {
        await win.loadURL(appRuntime.devServerUrl)
      } else {
        await win.loadFile(appRuntime.paths.indexHtmlPath)
      }
    },
    {
      logger: appRuntime.logger,
      /** --------------------------------------------------------------------
       * BrowserWindow のオプション設定
       * ------------------------------------------------------------------ */
      browserWindowOptions: {
        icon: getAppIconPath(appRuntime.paths.desktopPublic),
        autoHideMenuBar: process.platform !== 'darwin',
        // タイトルバーを完全に消す
        titleBarStyle: 'hidden',
        // macOS 以外は titleBarOverlay を有効にしてタイトルバーとコンテンツを重ねる
        // https://www.electronjs.org/docs/latest/tutorial/custom-title-bar#add-native-window-controls-windows-linux
        ...(process.platform !== 'darwin' ? { titleBarOverlay: createTitleBarOverlay() } : {}),
        webPreferences: {
          ...recommendedSecureOptions,
          preload: appRuntime.paths.preloadPath,
        },
      },
      /** --------------------------------------------------------------------
       * ナビゲーションポリシー設定
       * ------------------------------------------------------------------ */
      navigation: {
        allowedDevOrigin: appRuntime.allowedDevOrigin,
        rendererRootUrl: appRuntime.rendererRootUrl,
      },
      /** --------------------------------------------------------------------
       * ライフサイクルフック
       * ------------------------------------------------------------------ */
      onCreated: (win) => {
        const apiContext = apiFeature.createWindowContext({ win })
        unregisterWindow = appRuntime.registerWindow(win)
        unregisterWindowContext = apiContexts.register(win.webContents, apiContext)
      },
      onClosed: () => {
        unregisterWindowContext?.()
        unregisterWindowContext = null
        unregisterWindow?.()
        unregisterWindow = null
      },
    },
  ).catch((err) => {
    console.error(`Failed to create main window: ${String(err)}`)
  })
}
