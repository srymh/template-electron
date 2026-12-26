import { autoApprovableToolNames } from '@repo/ai-tools'
import { MCP_AUTO_APPROVE_MINUTES } from '@your-app-name/api/mcp-server'
import type {
  McpAutoApproveMinutes,
  McpAutoApprovedWrite,
  McpServerContext,
  McpServerStatus,
} from '@your-app-name/api/mcp-server'

import type { AppHost, DesktopFeature } from '../../app/feature'
import type { AppToolModule } from '../ai-chat/tools'
import { createApprovalBroker } from './approvals'
import { resolveBridgeCommand } from './bridge-command'
import { MCP_HOST, startMcpHttpServer } from './http-server'
import type { McpHttpServer } from './http-server'
import {
  MCP_ENDPOINT_PATH,
  issueMcpToken,
  readMcpSettings,
  resolveMcpSettingsPath,
  tokenExpiresAt,
  writeMcpSettings,
} from './settings'
import type { McpServerSettings } from './settings'
import { createAppMcpServer, selectMcpModules } from './tools'
import type { McpApprover } from './tools'

export type McpServerFeatureOptions = {
  /** アプリ固有のツールのまとまり（AI チャットと同じ） */
  getModules: () => AppToolModule[]
  /** アプリの版（MCP の serverInfo に載せる） */
  version: string
  /** アプリ（Electron）の実行ファイル。stdio の中継を起動するのに使う。省くと中継を案内しない */
  execPath?: string
  /** 書き込みの承認を求めたときに、利用者の目を引く（Dock のアイコンを弾ませるなど） */
  requestAttention?: () => void
  /** 承認の答えを待つ時間（テスト用） */
  approvalTimeoutMs?: number
  /** 今の日時（ミリ秒。テスト用） */
  now?: () => number
}

/** トークンの期限を見直す間隔の上限。長い期限でもタイマーの上限を超えないよう、区切って待つ。 */
const EXPIRY_CHECK_MAX_MS = 24 * 60 * 60 * 1000

const MINUTE_MS = 60 * 1000

/** 自動承認の長さとして受け付ける値か。 */
const isAutoApproveMinutes = (value: unknown): value is McpAutoApproveMinutes =>
  (MCP_AUTO_APPROVE_MINUTES as readonly unknown[]).includes(value)

export type McpServerFeature = DesktopFeature<McpServerContext> & {
  /** 設定が ON なら待ち受けを始める。アプリの起動時に 1 回呼ぶ */
  start: () => Promise<void>
}

/**
 * 外の AI（MCP のクライアント）へアプリのツールを出す機能。
 * `127.0.0.1` の Streamable HTTP（`/mcp`）で待ち受け、Bearer トークンと Host・Origin を確かめる。
 * 既定は OFF。設定とトークンは `electron/mcp-server.json` に、所有者だけが読める権限で置く。
 * トークンは無期限か、発行から決めた日数で期限が切れる。いつでも失効させて新しく発行できる。
 * 書き込むツールは、呼ばれるたびにアプリの画面へ承認を求め、承認されたときだけ実行する。
 * 利用者が自動承認を始めた間だけ、`autoApprovableToolNames` の書き込みは承認を求めずに実行し、画面へ知らせる。
 * 自動承認はメモリーにだけ持ち、期限・停止・待ち受けの終了・トークンの再発行・アプリの終了で毎回承認に戻る。
 * @param host - 保存先・終了処理・ログの能力
 * @param options - ツールのまとまりとアプリの版
 */
export function createMcpServerFeature(
  { appRuntime }: AppHost,
  {
    getModules,
    version,
    execPath,
    requestAttention,
    approvalTimeoutMs,
    now = Date.now,
  }: McpServerFeatureOptions,
): McpServerFeature {
  const settingsPath = resolveMcpSettingsPath(appRuntime.paths.electronDataPath)
  // 中継の起動方法は、状態を出すときに作る（機能を作るだけでは保存先のパスを読まない）
  const bridgeCommand = () =>
    execPath
      ? resolveBridgeCommand({ execPath, preloadPath: appRuntime.paths.preloadPath, settingsPath })
      : null
  let settings: McpServerSettings | null = null
  let server: McpHttpServer | null = null
  let error: string | null = null
  // 起動・停止・設定の変更は順番に行う
  let queue: Promise<unknown> = Promise.resolve()
  const listeners = new Set<(status: McpServerStatus) => void>()
  const approvals = createApprovalBroker({ timeoutMs: approvalTimeoutMs })

  // 書き込みの自動承認（利用者が一時的に許したもの）。設定ファイルには残さない
  let autoApprove: { startedAt: number; until: number | null } | null = null
  let autoApproveTimer: NodeJS.Timeout | null = null
  const autoApprovedListeners = new Set<(write: McpAutoApprovedWrite) => void>()
  const isAutoApproving = () =>
    autoApprove !== null && (autoApprove.until === null || now() < autoApprove.until)

  const approve: McpApprover = async (request) => {
    // 知らせる画面が無い（ログアウト中など）ときは、自動承認しない
    if (
      isAutoApproving() &&
      autoApprovedListeners.size > 0 &&
      autoApprovableToolNames.has(request.toolName)
    ) {
      return 'auto-approved'
    }
    requestAttention?.()
    return approvals.request(request)
  }

  const onAutoApproved = (toolName: string) => {
    const write = { toolName, at: new Date(now()).toISOString() }
    appRuntime.logger.info(`MCP の自動承認で書き込みました: ${toolName}`)
    for (const listener of autoApprovedListeners) {
      try {
        listener(write)
      } catch (cause) {
        appRuntime.logger.warn(`自動承認した書き込みを知らせられませんでした: ${String(cause)}`)
      }
    }
  }

  const modules = () => selectMcpModules(getModules())
  const toolNames = () =>
    modules().flatMap((module) => module.group.definitions.map((definition) => definition.name))
  const toIso = (time: number) => new Date(time).toISOString()

  const loadSettings = async () => {
    // 保存していなければ既定値（OFF）。ON にしたときに初めて保存する
    settings ??= await readMcpSettings(settingsPath)
    return settings
  }

  const statusOf = (current: McpServerSettings): McpServerStatus => {
    const expiresAt = tokenExpiresAt(current)
    return {
      enabled: current.enabled,
      state: server ? 'running' : error ? 'error' : 'stopped',
      url: `http://${MCP_HOST}:${current.port}${MCP_ENDPOINT_PATH}`,
      token: current.token,
      tokenIssuedAt: current.tokenIssuedAt,
      tokenLifetimeDays: current.tokenLifetimeDays,
      tokenExpiresAt: expiresAt,
      tokenExpired: expiresAt !== null && now() >= Date.parse(expiresAt),
      error,
      tools: toolNames(),
      bridge: bridgeCommand(),
      autoApprove:
        autoApprove && isAutoApproving()
          ? {
              startedAt: toIso(autoApprove.startedAt),
              until: autoApprove.until === null ? null : toIso(autoApprove.until),
            }
          : null,
      autoApprovableTools: toolNames().filter((name) => autoApprovableToolNames.has(name)),
    }
  }

  const broadcast = (status: McpServerStatus) => {
    for (const listener of listeners) {
      try {
        listener(status)
      } catch (cause) {
        appRuntime.logger.warn(`MCP サーバーの状態を知らせられませんでした: ${String(cause)}`)
      }
    }
  }

  // トークンの期限が来たら、画面へ知らせる（期限切れの表示と、新しく発行する案内のため）
  let expiryTimer: NodeJS.Timeout | null = null
  const watchExpiry = () => {
    if (expiryTimer) clearTimeout(expiryTimer)
    expiryTimer = null
    const current = settings
    const expiresAt = current ? tokenExpiresAt(current) : null
    if (!current || !current.enabled || expiresAt === null) return
    const remaining = Date.parse(expiresAt) - now()
    if (remaining <= 0) return
    expiryTimer = setTimeout(
      () => {
        expiryTimer = null
        if (settings !== current) return
        if (now() >= Date.parse(expiresAt)) broadcast(statusOf(current))
        else watchExpiry()
      },
      Math.min(remaining, EXPIRY_CHECK_MAX_MS),
    )
    expiryTimer.unref?.()
  }

  /**
   * 自動承認を終える（毎回承認に戻す）。知らせるのは呼んだ側。
   */
  const endAutoApprove = (reason: string) => {
    if (autoApproveTimer) clearTimeout(autoApproveTimer)
    autoApproveTimer = null
    if (!autoApprove) return
    autoApprove = null
    appRuntime.logger.info(`MCP の書き込みの自動承認を終えました: ${reason}`)
  }

  // 自動承認の期限が来たら、毎回承認に戻して画面へ知らせる
  const watchAutoApprove = () => {
    if (autoApproveTimer) clearTimeout(autoApproveTimer)
    autoApproveTimer = null
    const current = autoApprove
    if (!current || current.until === null) return
    const until = current.until
    const remaining = until - now()
    if (remaining <= 0) {
      endAutoApprove('期限が来ました')
      return
    }
    autoApproveTimer = setTimeout(
      () => {
        autoApproveTimer = null
        if (autoApprove !== current) return
        if (now() >= until) {
          endAutoApprove('期限が来ました')
          if (settings) broadcast(statusOf(settings))
        } else watchAutoApprove()
      },
      Math.min(remaining, EXPIRY_CHECK_MAX_MS),
    )
    autoApproveTimer.unref?.()
  }

  const stop = async () => {
    const running = server
    server = null
    approvals.rejectAll()
    if (running) await running.close()
  }

  const listen = async (current: McpServerSettings) => {
    await stop()
    error = null
    if (!current.enabled) return
    try {
      const running: McpHttpServer = await startMcpHttpServer({
        port: current.port,
        token: current.token,
        tokenExpiresAt: tokenExpiresAt(current),
        createServer: () =>
          createAppMcpServer(modules(), {
            version,
            // 停止前に受信し、再起動後に承認まで進んだ要求も断る。
            approve: (request) =>
              server === running ? approve(request) : Promise.resolve('unavailable'),
            onAutoApproved,
          }),
        onError: (cause) =>
          appRuntime.logger.warn(`MCP サーバーの要求で失敗しました: ${cause.message}`),
      })
      server = running
      appRuntime.logger.info(`MCP サーバーを起動しました: ${server.url}`)
    } catch (cause) {
      error =
        (cause as NodeJS.ErrnoException).code === 'EADDRINUSE'
          ? `ポート ${current.port} はほかのアプリが使っています`
          : String(cause)
      appRuntime.logger.warn(`MCP サーバーを起動できませんでした: ${error}`)
    }
  }

  /**
   * 設定を変えて保存し、待ち受けをやり直して、すべての window へ知らせる。
   * @param change - 次の設定。変えないときは `null`（`relisten` でなければ何もしない）
   * @param relisten - 設定が変わらなくても待ち受けをやり直すか
   */
  const update = (
    change: (current: McpServerSettings) => McpServerSettings | null,
    relisten = false,
  ) => {
    const run = queue.then(async () => {
      const current = await loadSettings()
      const next = change(current)
      if (!next && !relisten) return statusOf(current)
      if (next) {
        await writeMcpSettings(settingsPath, next)
        settings = next
        // 前のトークンを知っていたクライアントに、自動承認を引き継がせない
        if (next.token !== current.token) endAutoApprove('トークンを発行し直しました')
      }
      await listen(settings!)
      if (!server) endAutoApprove('待ち受けを終えました')
      watchExpiry()
      const status = statusOf(settings!)
      broadcast(status)
      return status
    })
    queue = run.catch(() => {})
    return run
  }

  /** 待ち受けの変更と順番をそろえて、自動承認を変え、すべての window へ知らせる。 */
  const changeAutoApprove = (change: () => void) => {
    const run = queue.then(async () => {
      const current = await loadSettings()
      change()
      watchAutoApprove()
      const status = statusOf(current)
      broadcast(status)
      return status
    })
    queue = run.catch(() => {})
    return run
  }

  appRuntime.addDispose(async () => {
    if (expiryTimer) clearTimeout(expiryTimer)
    endAutoApprove('アプリを終了します')
    autoApprovedListeners.clear()
    listeners.clear()
    await queue
    await stop()
  })

  return {
    start: async () => {
      await update(() => null, true)
    },
    createWindowContext: ({ win }) => {
      const windowListeners = new Set<(status: McpServerStatus) => void>()
      const forward = (status: McpServerStatus) => {
        for (const listener of windowListeners) listener(status)
      }
      listeners.add(forward)
      const stops: (() => void)[] = []
      win.once('closed', () => {
        listeners.delete(forward)
        windowListeners.clear()
        for (const stop of stops.splice(0)) stop()
      })
      return {
        getStatus: async () => {
          await queue
          return statusOf(await loadSettings())
        },
        setEnabled: ({ enabled }) =>
          update((current) => (current.enabled === enabled ? null : { ...current, enabled })),
        // 前のトークンを失効させ、新しく発行する（期限は今から数え直す）
        regenerateToken: () => update((current) => issueMcpToken(current, new Date(now()))),
        // 期限は発行した日時から数える（期限を短くして、すでに過ぎていれば、その時点で使えなくなる）
        setTokenLifetime: ({ days }) =>
          update((current) =>
            current.tokenLifetimeDays === days ? null : { ...current, tokenLifetimeDays: days },
          ),
        onStatusChanged: (listener) => {
          windowListeners.add(listener)
          return () => {
            windowListeners.delete(listener)
          }
        },
        respondApproval: async ({ id, approved }) => approvals.respond(id, approved),
        onApprovalRequested: (listener) => {
          const stop = approvals.onRequested(listener)
          stops.push(stop)
          return stop
        },
        onApprovalSettled: (listener) => {
          const stop = approvals.onSettled(listener)
          stops.push(stop)
          return stop
        },
        startAutoApprove: ({ minutes }) =>
          changeAutoApprove(() => {
            if (!isAutoApproveMinutes(minutes)) {
              throw new Error('自動承認の長さが正しくありません')
            }
            if (!server) throw new Error('MCP サーバーが待ち受けていません')
            const startedAt = now()
            autoApprove = {
              startedAt,
              until: minutes === null ? null : startedAt + minutes * MINUTE_MS,
            }
            const length = minutes === null ? 'アプリを終了するまで' : `${minutes} 分`
            appRuntime.logger.info(`MCP の書き込みの自動承認を始めました: ${length}`)
          }),
        stopAutoApprove: () => changeAutoApprove(() => endAutoApprove('利用者が止めました')),
        onAutoApproved: (listener) => {
          autoApprovedListeners.add(listener)
          const stop = () => {
            autoApprovedListeners.delete(listener)
          }
          stops.push(stop)
          return stop
        },
      }
    },
  }
}
