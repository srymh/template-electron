import { app, BrowserWindow } from 'electron'

import type { AppRuntime } from './app-runtime'

/** メインウィンドウを開く前の準備。完了を待ってからウィンドウを開く。 */
export type BeforeOpenMainWindow = ({
  appRuntime,
}: {
  appRuntime: AppRuntime
}) => void | Promise<void>

export type OpenMainWindow = ({ appRuntime }: { appRuntime: AppRuntime }) => void

export type StartAppOptions = {
  appRuntime: AppRuntime
  beforeOpenMainWindow: BeforeOpenMainWindow
  openMainWindow: OpenMainWindow
}

/**
 * app のイベント処理を登録し、準備を済ませてメインウィンドウを開く。
 * Electron の ready の後に呼ぶ。
 * @param options - 実行環境と、ウィンドウを開く前の準備・開く処理
 * @returns メインウィンドウを開き始めたら解決する
 * @throws 準備に失敗した場合に reject する
 */
export async function startApp(options: StartAppOptions) {
  const { appRuntime, beforeOpenMainWindow, openMainWindow } = options

  /** --------------------------------------------------------------------------
   *
   * app イベントハンドリング
   *
   * ------------------------------------------------------------------------ */

  /**
   * すべてのウィンドウが閉じられたときに発生します。
   *
   * https://www.electronjs.org/ja/docs/latest/api/app#%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88-window-all-closed
   */
  app.on('window-all-closed', () => {
    // すべてのウィンドウが閉じられたらアプリを終了します。ただし macOS では、
    // ユーザーが Cmd + Q で明示的に終了するまで、アプリケーションとメニューバーが
    // アクティブなままになるのが一般的です。
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  /**
   * [macOS 固有] アプリケーションがアクティブになったときに発生します。
   *
   * https://www.electronjs.org/ja/docs/latest/api/app#%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88-activate-macos
   */
  app.on('activate', () => {
    // macOS では、ドックアイコンがクリックされ、他に開いているウィンドウがない場合に
    // アプリ内でウィンドウを再作成するのが一般的です。
    if (BrowserWindow.getAllWindows().length === 0) {
      openMainWindow({ appRuntime })
    }
  })

  /**
   * アプリケーションがウィンドウを閉じ始める前に発生します。
   *
   * https://www.electronjs.org/ja/docs/latest/api/app#%E3%82%A4%E3%83%99%E3%83%B3%E3%83%88-before-quit
   */
  app.on('before-quit', (event) => {
    // Node の EventEmitter は async handler を await しないため、
    // preventDefault して破棄処理完了後に exit する。
    event.preventDefault()

    // IIFEの理由: Node.js の EventEmitter は async handler を await しないため
    void (async () => {
      try {
        const shouldExit = await appRuntime.dispose()
        if (!shouldExit) {
          return
        }
      } catch (err) {
        console.error('[app:before-quit] dispose did not finish; force exiting:', err)
      }

      // app.quit() だと before-quit が再度走る可能性があるため exit を使う
      app.exit(0)
    })()
  })

  /** --------------------------------------------------------------------------
   *
   * app 起動処理
   *
   * ------------------------------------------------------------------------ */

  await beforeOpenMainWindow({ appRuntime })
  openMainWindow({ appRuntime })
}
