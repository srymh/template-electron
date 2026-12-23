import { useState } from 'react'
import type { ReactNode } from 'react'

import { RotateCwIcon, ShieldAlertIcon } from 'lucide-react'

import { Button } from '@repo/ui-next/components/button'
import { Card } from '@repo/ui-next/components/card'
import { CopyButton } from '@repo/ui-next/components/copy-button'
import { SelectField } from '@repo/ui-next/components/select-field'
import { Separator } from '@repo/ui-next/components/separator'
import { SwitchField } from '@repo/ui-next/components/switch-field'
import { MCP_SERVER_NAME } from '@your-app-name/api/mcp-server'
import type {
  McpAutoApproveMinutes,
  McpBridgeCommand,
  McpServerStatus,
} from '@your-app-name/api/mcp-server'

import { useMcpServerMutations, useMcpServerStatus } from '../api/mcp-server'

/** Claude Code に登録するコマンド。トークンを含むので画面には出さず、コピーだけにする。 */
export const claudeCodeCommand = ({ url, token }: Pick<McpServerStatus, 'url' | 'token'>) =>
  `claude mcp add --transport http ${MCP_SERVER_NAME} ${url} --header "Authorization: Bearer ${token}"`

/**
 * Claude Desktop の `claude_desktop_config.json` に足す設定。stdio の中継を起動する。
 * 中継は接続先とトークンをアプリの設定から読むので、トークンを含まない。
 */
export const claudeDesktopConfig = (bridge: McpBridgeCommand) =>
  JSON.stringify({ mcpServers: { [MCP_SERVER_NAME]: bridge } }, null, 2)

/**
 * ChatGPT デスクトップ（Chat・Work・Codex。設定は Codex と共通）の `~/.codex/config.toml` に足す設定。
 * Claude Desktop と同じ stdio の中継を起動するので、トークンを含まない。
 * ツールの呼び出しを待つ時間の既定（60 秒）は、書き込みの承認を待つ時間（main で 2 分）より短いので延ばす。
 */
export const chatGptDesktopConfig = (bridge: McpBridgeCommand) => {
  // TOML の基本文字列は、JSON の文字列と同じ書き方で書ける（Windows のパスの区切りも逃がす）
  const str = (value: string) => JSON.stringify(value)
  return [
    `[mcp_servers.${MCP_SERVER_NAME}]`,
    `command = ${str(bridge.command)}`,
    `args = [${bridge.args.map(str).join(', ')}]`,
    'tool_timeout_sec = 180',
    '',
    `[mcp_servers.${MCP_SERVER_NAME}.env]`,
    ...Object.entries(bridge.env).map(([key, value]) => `${key} = ${str(value)}`),
    '',
  ].join('\n')
}

/**
 * ChatGPT デスクトップの `~/.codex/config.toml` に足す、HTTP で直接つなぐ設定。
 * ツールの呼び出しを待つ時間の既定（60 秒）は、書き込みの承認を待つ時間（main で 2 分）より短いので延ばす。
 */
export const chatGptDesktopHttpConfig = ({ url, token }: Pick<McpServerStatus, 'url' | 'token'>) =>
  [
    `[mcp_servers.${MCP_SERVER_NAME}]`,
    `url = ${JSON.stringify(url)}`,
    `http_headers = { Authorization = ${JSON.stringify(`Bearer ${token}`)} }`,
    'tool_timeout_sec = 180',
    '',
  ].join('\n')

/** トークンの有効期限の選択肢。`never` は無期限、ほかは発行からの日数。 */
const lifetimeOptions = [
  { value: 'never', label: '無期限' },
  { value: '1', label: '1 日' },
  { value: '7', label: '7 日' },
  { value: '30', label: '30 日' },
  { value: '90', label: '90 日' },
] as const

type LifetimeOption = (typeof lifetimeOptions)[number]['value']

const toLifetimeOption = (days: number | null): LifetimeOption =>
  lifetimeOptions.find((option) => option.value === String(days ?? 'never'))?.value ?? 'never'

const pad = (value: number) => String(value).padStart(2, '0')

/** 日時を `YYYY-MM-DD HH:mm`（この端末の時刻）で出す。 */
export const formatDateTime = (value: string) => {
  const date = new Date(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** トークンの発行日時と期限の説明。 */
export const describeTokenLifetime = (
  status: Pick<McpServerStatus, 'tokenIssuedAt' | 'tokenExpiresAt'>,
) =>
  status.tokenExpiresAt === null
    ? `発行 ${formatDateTime(status.tokenIssuedAt)} · 無期限（失効させるまで使えます）`
    : `発行 ${formatDateTime(status.tokenIssuedAt)} · 期限 ${formatDateTime(status.tokenExpiresAt)}`

/** 画面に出すときは、トークンの先頭だけを見せる。 */
const maskToken = (token: string) => `${token.slice(0, 6)}…`

/** 書き込みの自動承認の長さの選択肢。`session` はアプリを終了するまで。 */
const autoApproveOptions = [
  { value: '15', label: '15 分' },
  { value: '60', label: '1 時間' },
  { value: 'session', label: 'アプリを終了するまで' },
] as const

type AutoApproveOption = (typeof autoApproveOptions)[number]['value']

const toAutoApproveMinutes = (option: AutoApproveOption): McpAutoApproveMinutes =>
  option === 'session' ? null : (Number(option) as McpAutoApproveMinutes)

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** 左に名前と説明、右に操作を置く行。 */
function Row({
  title,
  description,
  children,
}: {
  title: string
  description: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-muted-foreground text-sm">{description}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}

/** 値を 1 行で見せ、コピーできるようにする行。 */
function CopyRow({ label, shown, value }: { label: string; shown: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="font-medium">{label}</div>
        <div className="text-muted-foreground truncate font-mono">{shown}</div>
      </div>
      <CopyButton value={value} label={`${label}をコピー`} />
    </div>
  )
}

/**
 * 外の AI（MCP のクライアント）にアプリのツールを出す設定（Electron 版だけ）。
 * 既定は OFF。ON にすると `127.0.0.1` だけで待ち受け、トークンを持つクライアントだけが使える。
 */
export function McpServerSettings() {
  const status = useMcpServerStatus()
  const { setEnabled, regenerateToken, setTokenLifetime, startAutoApprove, stopAutoApprove } =
    useMcpServerMutations()
  const [autoApproveOption, setAutoApproveOption] = useState<AutoApproveOption>('15')
  if (!status.data) return null
  const current = status.data
  const failure =
    setEnabled.error ??
    regenerateToken.error ??
    setTokenLifetime.error ??
    startAutoApprove.error ??
    stopAutoApprove.error

  return (
    <Card
      title="外の AI（MCP）"
      description="このマシンの AI のクライアント（Claude Code など）から、アプリのデータを読み書きする"
    >
      <SwitchField
        label="MCP サーバー"
        description="書き込みは、アプリの画面で承認したときだけ実行します（既定は毎回）"
        checked={current.enabled}
        onCheckedChange={(checked) => setEnabled.mutate(checked)}
      />
      {failure && (
        <p role="alert" className="text-destructive">
          変更できませんでした: {errorMessage(failure)}
        </p>
      )}
      {current.enabled && current.state === 'error' && (
        <p role="alert" className="text-destructive">
          待ち受けられませんでした: {current.error ?? '—'}
        </p>
      )}
      {current.enabled && current.state === 'running' && (
        <>
          <p role="status">
            {current.url} で待ち受けています · ツール {current.tools.length} 個
          </p>
          {current.tokenExpired && (
            <p role="alert" className="text-destructive">
              トークンの期限が切れています。新しく発行するまで、外の AI はつなげません
            </p>
          )}

          <Separator />

          <Row
            title="書き込みの自動承認"
            description={
              current.autoApprove ? (
                <span role="status" className="text-destructive">
                  外の AI の書き込みを自動承認しています ·{' '}
                  {current.autoApprove.until === null
                    ? 'アプリを終了するまで'
                    : `${formatDateTime(current.autoApprove.until)} まで`}
                </span>
              ) : (
                `一時的に、承認を求めずに実行します（対象 ${current.autoApprovableTools.length} 個）。期限が来るか、止める・MCP サーバーを OFF にする・トークンを発行し直す・アプリを終了すると、毎回承認に戻ります`
              )
            }
          >
            {current.autoApprove ? (
              <Button
                variant="outline"
                onClick={() => stopAutoApprove.mutate()}
                disabled={stopAutoApprove.isPending}
              >
                止める
              </Button>
            ) : (
              <>
                <SelectField
                  label="自動承認する長さ"
                  value={autoApproveOption}
                  onValueChange={setAutoApproveOption}
                  options={autoApproveOptions}
                  className="h-7 w-40"
                />
                <Button
                  variant="outline"
                  onClick={() => startAutoApprove.mutate(toAutoApproveMinutes(autoApproveOption))}
                  disabled={startAutoApprove.isPending}
                  data-agent-confirm="外の AI の書き込みの自動承認を始める"
                >
                  <ShieldAlertIcon aria-hidden />
                  始める
                </Button>
              </>
            )}
          </Row>

          <Separator />

          <Row title="トークンの有効期限" description={describeTokenLifetime(current)}>
            <SelectField
              label="トークンの有効期限"
              value={toLifetimeOption(current.tokenLifetimeDays)}
              onValueChange={(value) =>
                setTokenLifetime.mutate(value === 'never' ? null : Number(value))
              }
              options={lifetimeOptions}
              className="h-7 w-28"
            />
          </Row>
          <Row
            title="トークンの失効"
            description="トークンを知っているクライアントは、アプリのデータを読めます。漏れたら新しく発行し、クライアントに登録し直してください（中継の設定はそのまま使えます）"
          >
            <Button
              variant="outline"
              onClick={() => regenerateToken.mutate()}
              disabled={regenerateToken.isPending}
            >
              <RotateCwIcon aria-hidden />
              失効させて新しく発行
            </Button>
          </Row>

          <Separator />

          <CopyRow label="URL" shown={current.url} value={current.url} />
          <CopyRow label="トークン" shown={maskToken(current.token)} value={current.token} />
          <CopyRow
            label="Claude Code に登録するコマンド"
            shown={`claude mcp add --transport http ${MCP_SERVER_NAME} … --header "Authorization: Bearer ${maskToken(current.token)}"`}
            value={claudeCodeCommand(current)}
          />
          {current.bridge && (
            <CopyRow
              label="Claude Desktop の設定"
              shown="claude_desktop_config.json の mcpServers に足す（stdio の中継）"
              value={claudeDesktopConfig(current.bridge)}
            />
          )}
          {current.bridge && (
            <CopyRow
              label="ChatGPT デスクトップの設定（中継）"
              shown="~/.codex/config.toml に足す（Chat・Work・Codex で共通。トークンは書かない）"
              value={chatGptDesktopConfig(current.bridge)}
            />
          )}
          <CopyRow
            label="ChatGPT デスクトップの設定（HTTP で直接）"
            shown="~/.codex/config.toml に足す（中継なし。トークンを設定に書く）"
            value={chatGptDesktopHttpConfig(current)}
          />
        </>
      )}
    </Card>
  )
}
