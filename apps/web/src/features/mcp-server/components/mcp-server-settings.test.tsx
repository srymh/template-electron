import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { McpServerStatus } from '@your-app-name/api/mcp-server'

import {
  McpServerSettings,
  describeTokenLifetime,
  formatDateTime,
  chatGptDesktopConfig,
  chatGptDesktopHttpConfig,
  claudeCodeCommand,
  claudeDesktopConfig,
} from './mcp-server-settings'

const api = vi.hoisted(() => {
  const listeners = new Set<(status: unknown) => void>()
  return {
    listeners,
    mcpServer: {
      getStatus: vi.fn(),
      setEnabled: vi.fn(),
      regenerateToken: vi.fn(),
      setTokenLifetime: vi.fn(),
      startAutoApprove: vi.fn(),
      stopAutoApprove: vi.fn(),
      on: {
        statusChanged: (listener: (status: unknown) => void) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      },
    },
  }
})
vi.mock('@your-app-name/api/renderer', () => ({ mcpServer: api.mcpServer }))

const TOKEN = 'abcdef0123456789abcdef0123456789abcdef01234'

const status = (overrides: Partial<McpServerStatus> = {}): McpServerStatus => ({
  enabled: false,
  state: 'stopped',
  url: 'http://127.0.0.1:39381/mcp',
  token: TOKEN,
  tokenIssuedAt: '2026-12-06T01:00:00.000Z',
  tokenLifetimeDays: null,
  tokenExpiresAt: null,
  tokenExpired: false,
  error: null,
  bridge: null,
  tools: ['listTodos', 'listNotes'],
  autoApprove: null,
  autoApprovableTools: ['createTodo'],
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  api.listeners.clear()
})
afterEach(() => cleanup())

function renderSettings() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <McpServerSettings />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('MCP サーバーの設定', () => {
  it('OFF のときは、切り替えだけを出し、接続先もトークンも出さない', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(status())

    // Act
    renderSettings()

    // Assert
    const toggle = await screen.findByRole('switch', { name: /MCP サーバー/u })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByText(/127\.0\.0\.1/u)).toBeNull()
  })

  it('ON にすると待ち受けの状態と接続先を出し、トークンは先頭だけを見せる', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(status())
    api.mcpServer.setEnabled.mockResolvedValue(status({ enabled: true, state: 'running' }))
    const user = renderSettings()

    // Act
    await user.click(await screen.findByRole('switch', { name: /MCP サーバー/u }))

    // Assert
    expect(api.mcpServer.setEnabled).toHaveBeenCalledWith({ enabled: true })
    expect(await screen.findByText(/で待ち受けています · ツール 2 個/u)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'トークンをコピー' })).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'ChatGPT デスクトップの設定（HTTP で直接）をコピー' }),
    ).toBeTruthy()
    expect(document.body.textContent).not.toContain(TOKEN)
  })

  it('待ち受けられなければ、理由を出す', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(
      status({ enabled: true, state: 'error', error: 'ポート 39381 はほかのアプリが使っています' }),
    )

    // Act
    renderSettings()

    // Assert
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText(/ポート 39381 はほかのアプリが使っています/u)).toBeTruthy()
  })

  it('ほかの window で切り替えた状態に置き換わる', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(status())
    renderSettings()
    await screen.findByRole('switch', { name: /MCP サーバー/u })

    // Act
    act(() => {
      for (const listener of api.listeners) listener(status({ enabled: true, state: 'running' }))
    })

    // Assert
    expect(await screen.findByText(/で待ち受けています/u)).toBeTruthy()
  })
})

describe('claudeCodeCommand', () => {
  it('URL とトークンを付けて、HTTP で登録するコマンドを作る', () => {
    // Act
    const command = claudeCodeCommand(status())

    // Assert
    expect(command).toBe(
      `claude mcp add --transport http your-app-name http://127.0.0.1:39381/mcp --header "Authorization: Bearer ${TOKEN}"`,
    )
  })
})

describe('claudeDesktopConfig', () => {
  it('中継を起動する設定を、トークンを含めずに作る', () => {
    // Arrange
    const bridge = {
      command: '/App/YourAppName',
      args: ['/App/mcp-bridge.cjs', '--config', '/data/electron/mcp-server.json'],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    }

    // Act
    const config = JSON.parse(claudeDesktopConfig(bridge))

    // Assert
    expect(config).toEqual({ mcpServers: { 'your-app-name': bridge } })
    expect(JSON.stringify(config)).not.toContain(TOKEN)
  })
})

describe('chatGptDesktopConfig', () => {
  it('中継を起動する TOML を、パスを文字列として書き、承認を待てる時間を付けて作る', () => {
    // Arrange
    const bridge = {
      command: 'C:\\Program Files\\YourAppName\\YourAppName.exe',
      args: ['C:\\App\\mcp-bridge.cjs', '--config', 'C:\\data\\electron\\mcp-server.json'],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    }

    // Act
    const toml = chatGptDesktopConfig(bridge)

    // Assert
    expect(toml).toBe(
      [
        '[mcp_servers.your-app-name]',
        'command = "C:\\\\Program Files\\\\YourAppName\\\\YourAppName.exe"',
        'args = ["C:\\\\App\\\\mcp-bridge.cjs", "--config", "C:\\\\data\\\\electron\\\\mcp-server.json"]',
        'tool_timeout_sec = 180',
        '',
        '[mcp_servers.your-app-name.env]',
        'ELECTRON_RUN_AS_NODE = "1"',
        '',
      ].join('\n'),
    )
  })
})

describe('chatGptDesktopHttpConfig', () => {
  it('URL と Bearer トークンのヘッダーで直接つなぐ TOML を、承認を待てる時間を付けて作る', () => {
    // Act
    const toml = chatGptDesktopHttpConfig(status())

    // Assert
    expect(toml).toBe(
      [
        '[mcp_servers.your-app-name]',
        'url = "http://127.0.0.1:39381/mcp"',
        `http_headers = { Authorization = "Bearer ${TOKEN}" }`,
        'tool_timeout_sec = 180',
        '',
      ].join('\n'),
    )
  })
})

describe('トークンの有効期限と失効', () => {
  it('期限が切れていれば、つなげないことを出す', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(
      status({
        enabled: true,
        state: 'running',
        tokenLifetimeDays: 7,
        tokenExpiresAt: '2026-12-13T01:00:00.000Z',
        tokenExpired: true,
      }),
    )

    // Act
    renderSettings()

    // Assert
    expect(await screen.findByText(/トークンの期限が切れています/u)).toBeTruthy()
  })

  it('失効させて新しく発行する', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(status({ enabled: true, state: 'running' }))
    api.mcpServer.regenerateToken.mockResolvedValue(
      status({ enabled: true, state: 'running', token: 'n'.repeat(43) }),
    )
    const user = renderSettings()

    // Act
    await user.click(await screen.findByRole('button', { name: /失効させて新しく発行/u }))

    // Assert
    expect(api.mcpServer.regenerateToken).toHaveBeenCalledOnce()
  })

  it('無期限か、発行日時と期限を出す', () => {
    // Act
    const never = describeTokenLifetime(status())
    const limited = describeTokenLifetime(status({ tokenExpiresAt: '2026-12-13T01:00:00.000Z' }))

    // Assert
    expect(never).toBe(
      `発行 ${formatDateTime('2026-12-06T01:00:00.000Z')} · 無期限（失効させるまで使えます）`,
    )
    expect(limited).toBe(
      `発行 ${formatDateTime('2026-12-06T01:00:00.000Z')} · 期限 ${formatDateTime('2026-12-13T01:00:00.000Z')}`,
    )
  })
})

describe('書き込みの自動承認', () => {
  it('既定は毎回承認で、選んだ長さで自動承認を始める', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(status({ enabled: true, state: 'running' }))
    api.mcpServer.startAutoApprove.mockResolvedValue(
      status({
        enabled: true,
        state: 'running',
        autoApprove: { startedAt: '2026-12-06T01:00:00.000Z', until: '2026-12-06T01:15:00.000Z' },
      }),
    )
    const user = renderSettings()

    // Act
    await user.click(await screen.findByRole('button', { name: /始める/u }))

    // Assert
    expect(api.mcpServer.startAutoApprove).toHaveBeenCalledWith({ minutes: 15 })
    expect(await screen.findByText(/外の AI の書き込みを自動承認しています/u)).toBeTruthy()
  })

  it('自動承認の間は、止めるボタンを出し、押すと止める', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(
      status({
        enabled: true,
        state: 'running',
        autoApprove: { startedAt: '2026-12-06T01:00:00.000Z', until: null },
      }),
    )
    api.mcpServer.stopAutoApprove.mockResolvedValue(status({ enabled: true, state: 'running' }))
    const user = renderSettings()

    await screen.findByText(/アプリを終了するまで/u)
    const startShown = screen.queryByRole('button', { name: /始める/u })

    // Act
    await user.click(screen.getByRole('button', { name: '止める' }))

    // Assert
    expect(startShown).toBeNull()
    expect(api.mcpServer.stopAutoApprove).toHaveBeenCalledOnce()
  })
})
