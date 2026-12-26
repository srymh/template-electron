import type { AddListener, ApiInterface, WithCallerKeyApi } from '@repo/ipc'

// -----------------------------------------------------------------------------
// 型定義

export const MCP_SERVER_API_KEY = 'mcpServer' as const
export type McpServerApiKey = typeof MCP_SERVER_API_KEY

/** クライアントに登録する、この MCP サーバーの名前。 */
export const MCP_SERVER_NAME = 'your-app-name'

/** stdio だけに対応するクライアント（Claude Desktop など）が起動する中継。 */
export type McpBridgeCommand = {
  command: string
  args: string[]
  env: Record<string, string>
}

/** 外の AI へツールを出す MCP サーバーの状態。 */
export type McpServerStatus = {
  /** 起動時に待ち受ける設定か（既定は OFF） */
  enabled: boolean
  /** 待ち受けの状態 */
  state: 'stopped' | 'running' | 'error'
  /** エンドポイントの URL（`http://127.0.0.1:<port>/mcp`） */
  url: string
  /** Bearer トークン */
  token: string
  /** トークンを発行した日時（ISO 8601） */
  tokenIssuedAt: string
  /** トークンの有効期限（発行から何日か）。`null` なら無期限 */
  tokenLifetimeDays: number | null
  /** トークンの期限（ISO 8601）。無期限なら `null` */
  tokenExpiresAt: string | null
  /** トークンの期限が切れているか（切れていれば、外の AI はつなげない） */
  tokenExpired: boolean
  /** 待ち受けに失敗した理由 */
  error: string | null
  /** 出しているツールの名前 */
  tools: string[]
  /** stdio の中継の起動方法。用意できないときは `null` */
  bridge: McpBridgeCommand | null
  /** 書き込みの自動承認。`null` なら毎回承認する（既定） */
  autoApprove: McpAutoApprove | null
  /** 出しているツールのうち、自動承認の間は承認を省けるもの */
  autoApprovableTools: string[]
}

/**
 * 外の AI の書き込みの自動承認（利用者が一時的に許したもの）。
 * アプリの終了・MCP サーバーの停止・トークンの再発行・期限で終わる。設定には残さない。
 */
export type McpAutoApprove = {
  /** 始めた日時（ISO 8601） */
  startedAt: string
  /** 終わる日時（ISO 8601）。`null` ならアプリを終了するまで */
  until: string | null
}

/** 自動承認で選べる長さ（分）。`null` はアプリを終了するまで。 */
export const MCP_AUTO_APPROVE_MINUTES = [15, 60, null] as const
export type McpAutoApproveMinutes = (typeof MCP_AUTO_APPROVE_MINUTES)[number]

/** 自動承認で、承認を求めずに実行した書き込み。 */
export type McpAutoApprovedWrite = {
  toolName: string
  /** 書き込みが成功した日時（ISO 8601） */
  at: string
}

/** 外の AI からの書き込みの承認の求め。 */
export type McpApprovalRequest = {
  id: string
  toolName: string
  /** ツールの説明 */
  description: string
  /** ツールに渡された引数 */
  args: unknown
  /** 答えが無ければ断る日時（ISO 8601） */
  expiresAt: string
}

export type McpServerContext = {
  getStatus: () => Promise<McpServerStatus>
  /** 待ち受けを切り替え、設定に残す。 */
  setEnabled: (options: { enabled: boolean }) => Promise<McpServerStatus>
  /** トークンを失効させ、新しく発行する。登録済みのクライアントは設定し直しが要る（中継を除く）。 */
  regenerateToken: () => Promise<McpServerStatus>
  /** トークンの有効期限（発行から何日か）を変える。`null` なら無期限。期限は発行した日時から数える。 */
  setTokenLifetime: (options: { days: number | null }) => Promise<McpServerStatus>
  onStatusChanged: AddListener<McpServerStatus>
  /** 書き込みの承認の求めに答える。答え済み・期限切れなら何もしない。 */
  respondApproval: (options: { id: string; approved: boolean }) => Promise<void>
  onApprovalRequested: AddListener<McpApprovalRequest>
  /** 承認の求めが、答え・期限切れ・ほかの window での答えで終わった */
  onApprovalSettled: AddListener<{ id: string }>
  /**
   * 書き込みの自動承認を始める（始めていれば、長さを選び直す）。待ち受けていなければ失敗する。
   * 外の AI からは呼べない（MCP のツールにしない）。
   */
  startAutoApprove: (options: { minutes: McpAutoApproveMinutes }) => Promise<McpServerStatus>
  /** 書き込みの自動承認をやめ、毎回承認に戻す。 */
  stopAutoApprove: () => Promise<McpServerStatus>
  /** 自動承認で、承認を求めずに書き込みを実行した */
  onAutoApproved: AddListener<McpAutoApprovedWrite>
}

// -----------------------------------------------------------------------------
// インターフェイス定義

export type McpServerApi = ApiInterface<{
  getStatus: () => Promise<McpServerStatus>
  setEnabled: (options: { enabled: boolean }) => Promise<McpServerStatus>
  regenerateToken: () => Promise<McpServerStatus>
  setTokenLifetime: (options: { days: number | null }) => Promise<McpServerStatus>
  respondApproval: (options: { id: string; approved: boolean }) => Promise<void>
  startAutoApprove: (options: { minutes: McpAutoApproveMinutes }) => Promise<McpServerStatus>
  stopAutoApprove: () => Promise<McpServerStatus>
  on: {
    statusChanged: AddListener<McpServerStatus>
    approvalRequested: AddListener<McpApprovalRequest>
    approvalSettled: AddListener<{ id: string }>
    autoApproved: AddListener<McpAutoApprovedWrite>
  }
}>

// -----------------------------------------------------------------------------
// 実装

export function getMcpServerApi<TKey>(
  getContext: (key: TKey) => McpServerContext,
): WithCallerKeyApi<McpServerApi, TKey> {
  return {
    getStatus: (key) => () => getContext(key).getStatus(),
    setEnabled: (key) => (options) => getContext(key).setEnabled(options),
    regenerateToken: (key) => () => getContext(key).regenerateToken(),
    setTokenLifetime: (key) => (options) => getContext(key).setTokenLifetime(options),
    respondApproval: (key) => (options) => getContext(key).respondApproval(options),
    startAutoApprove: (key) => (options) => getContext(key).startAutoApprove(options),
    stopAutoApprove: (key) => () => getContext(key).stopAutoApprove(),
    on: {
      statusChanged: (key) => (listener) => getContext(key).onStatusChanged(listener),
      approvalRequested: (key) => (listener) => getContext(key).onApprovalRequested(listener),
      approvalSettled: (key) => (listener) => getContext(key).onApprovalSettled(listener),
      autoApproved: (key) => (listener) => getContext(key).onAutoApproved(listener),
    },
  }
}
