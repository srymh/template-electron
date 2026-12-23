import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { McpServerStatus } from '@your-app-name/api/mcp-server'

import { McpAutoApproveStatus, describeAutoApproveRemaining } from './mcp-auto-approve-status'

const api = vi.hoisted(() => ({
  mcpServer: {
    getStatus: vi.fn(),
    stopAutoApprove: vi.fn(),
    on: { statusChanged: () => () => {} },
  },
  navigate: vi.fn(),
}))
vi.mock('@your-app-name/api/renderer', () => ({ mcpServer: api.mcpServer }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => api.navigate }))

const status = (overrides: Partial<McpServerStatus> = {}): McpServerStatus => ({
  enabled: true,
  state: 'running',
  url: 'http://127.0.0.1:39381/mcp',
  token: 't'.repeat(43),
  tokenIssuedAt: '2026-12-06T01:00:00.000Z',
  tokenLifetimeDays: null,
  tokenExpiresAt: null,
  tokenExpired: false,
  error: null,
  bridge: null,
  tools: ['createTodo'],
  autoApprove: null,
  autoApprovableTools: ['createTodo'],
  ...overrides,
})

beforeEach(() => vi.clearAllMocks())
afterEach(() => cleanup())

function renderStatus() {
  const view = render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <div data-testid="bar">
        <McpAutoApproveStatus />
      </div>
    </QueryClientProvider>,
  )
  return { view, user: userEvent.setup() }
}

describe('自動承認のステータス', () => {
  it('毎回承認のときは何も出さない', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(status())

    // Act
    renderStatus()

    // Assert
    await vi.waitFor(() => expect(api.mcpServer.getStatus).toHaveBeenCalled())
    expect(screen.getByTestId('bar').childElementCount).toBe(0)
  })

  it('ステータスから 設定を直接開く', async () => {
    api.mcpServer.getStatus.mockResolvedValue(
      status({ autoApprove: { startedAt: '2026-12-06T01:00:00.000Z', until: null } }),
    )
    const { user } = renderStatus()
    await user.click(await screen.findByRole('button', { name: /外の AI の書き込みを自動承認中/u }))
    await user.click(await screen.findByRole('button', { name: 'MCP の設定' }))
    expect(api.navigate).toHaveBeenCalledWith({ to: '/settings' })
  })

  it('自動承認の間は出し、開いて止められる', async () => {
    // Arrange
    api.mcpServer.getStatus.mockResolvedValue(
      status({ autoApprove: { startedAt: '2026-12-06T01:00:00.000Z', until: null } }),
    )
    api.mcpServer.stopAutoApprove.mockResolvedValue(status())
    const { user } = renderStatus()

    // Act
    await user.click(await screen.findByRole('button', { name: /外の AI の書き込みを自動承認中/u }))
    await user.click(await screen.findByRole('button', { name: '止める' }))

    // Assert
    expect(api.mcpServer.stopAutoApprove).toHaveBeenCalledOnce()
  })
})

describe('describeAutoApproveRemaining', () => {
  it.each([
    [null, '自動承認 終了まで'],
    ['2026-12-06T01:14:30.000Z', '自動承認 残り 15 分'],
    ['2026-12-06T01:00:10.000Z', '自動承認 残り 1 分'],
    ['2026-12-06T02:00:00.000Z', '自動承認 残り 1 時間'],
    ['2026-12-06T02:30:00.000Z', '自動承認 残り 1 時間 30 分'],
  ])('期限 %s は「%s」と出す', (until, expected) => {
    // Arrange
    const now = Date.parse('2026-12-06T01:00:00.000Z')

    // Act
    const label = describeAutoApproveRemaining(
      { startedAt: '2026-12-06T01:00:00.000Z', until },
      now,
    )

    // Assert
    expect(label).toBe(expected)
  })
})
