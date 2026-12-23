import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

/** 既定の待ち受けポート。 */
export const DEFAULT_MCP_PORT = 39_381

/** MCP サーバーのエンドポイントの道すじ。 */
export const MCP_ENDPOINT_PATH = '/mcp'

/**
 * MCP サーバーの設定。中継（stdio）もこのファイルを読んで接続先とトークンを知る。
 * トークンを含むので、所有者だけが読み書きできる権限で保存する。
 */
export type McpServerSettings = {
  version: 1
  /** 起動時に待ち受けるか。既定は OFF */
  enabled: boolean
  port: number
  /** Bearer トークン。外の AI のクライアントに設定する */
  token: string
  /** トークンを発行した日時（ISO 8601） */
  tokenIssuedAt: string
  /** トークンの有効期限（発行から何日か）。`null` なら無期限（失効させるまで使える） */
  tokenLifetimeDays: number | null
}

/** 選べるトークンの有効期限（日数）。`null` は無期限。 */
export const MCP_TOKEN_LIFETIME_OPTIONS = [null, 1, 7, 30, 90] as const

const DAY_MS = 24 * 60 * 60 * 1000

/** 有効期限として受け付ける日数か。 */
export const isTokenLifetimeDays = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 365

/**
 * トークンの期限を求める。I/O は行わない。
 * @returns 期限（ISO 8601）。無期限なら `null`
 */
export function tokenExpiresAt(
  settings: Pick<McpServerSettings, 'tokenIssuedAt' | 'tokenLifetimeDays'>,
): string | null {
  if (settings.tokenLifetimeDays === null) return null
  const issued = Date.parse(settings.tokenIssuedAt)
  return new Date(issued + settings.tokenLifetimeDays * DAY_MS).toISOString()
}

/**
 * 新しいトークンを発行した設定を返す。前のトークンはこの時点で使えなくなる。
 * @param now - 発行した日時
 */
export const issueMcpToken = (
  settings: McpServerSettings,
  now = new Date(),
): McpServerSettings => ({
  ...settings,
  token: createMcpToken(),
  tokenIssuedAt: now.toISOString(),
})

/**
 * MCP サーバーの設定の保存先。Electron 版だけの機能なので `electron/` に置く。
 * @param electronDataPath - host が決めた Electron 専用データの保存先
 */
export function resolveMcpSettingsPath(electronDataPath: string) {
  return path.join(electronDataPath, 'mcp-server.json')
}

/** 推測できないトークンを作る。 */
export const createMcpToken = () => randomBytes(32).toString('base64url')

const isPort = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1024 && value <= 65_535

/**
 * 設定を読む。無い・読めない・形が違う項目は既定値にする（トークンは作り直す）。
 * 期限の項目が無い（期限を入れる前の）設定は、無期限で、読んだ時点で発行したものとして扱う。
 * @param filePath - `resolveMcpSettingsPath` の値
 * @param now - 発行日時が無いときに使う日時
 */
export async function readMcpSettings(
  filePath: string,
  now = new Date(),
): Promise<McpServerSettings> {
  let parsed: Partial<McpServerSettings> | null = null
  try {
    parsed = JSON.parse(await fs.readFile(filePath, 'utf8')) as Partial<McpServerSettings> | null
  } catch {
    parsed = null
  }
  const hasToken = typeof parsed?.token === 'string' && parsed.token.length >= 32
  const issuedAt =
    hasToken &&
    typeof parsed?.tokenIssuedAt === 'string' &&
    !Number.isNaN(Date.parse(parsed.tokenIssuedAt))
      ? parsed.tokenIssuedAt
      : now.toISOString()
  return {
    version: 1,
    enabled: parsed?.enabled === true,
    port: isPort(parsed?.port) ? parsed.port : DEFAULT_MCP_PORT,
    token: hasToken ? parsed!.token! : createMcpToken(),
    tokenIssuedAt: issuedAt,
    tokenLifetimeDays: isTokenLifetimeDays(parsed?.tokenLifetimeDays)
      ? parsed.tokenLifetimeDays
      : null,
  }
}

/**
 * 設定を保存する。一時ファイルに書いてから置き換え、所有者だけが読み書きできるようにする。
 */
export async function writeMcpSettings(filePath: string, settings: McpServerSettings) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const temporary = `${filePath}.tmp`
  await fs.writeFile(temporary, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 })
  await fs.chmod(temporary, 0o600)
  await fs.rename(temporary, filePath)
}
