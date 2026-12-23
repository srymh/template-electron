import { webcrypto } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAgent } from '@ui-sdk/react/agent'

import { ChatGptSettings } from './chatgpt-settings'

const api = vi.hoisted(() => ({
  prepareChatGpt: vi.fn(),
  authorizeChatGpt: vi.fn(),
  cancelChatGpt: vi.fn(),
  saveChatGpt: vi.fn(),
  getChatGptStatus: vi.fn(),
  disconnectChatGpt: vi.fn(),
}))
vi.mock('@your-app-name/api/renderer', () => ({ aiChat: api }))

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  vi.stubGlobal('crypto', webcrypto)
  api.getChatGptStatus.mockResolvedValue({ connected: false })
  api.prepareChatGpt.mockResolvedValue('http://127.0.0.1:32123/auth/callback')
  api.cancelChatGpt.mockResolvedValue(undefined)
  api.saveChatGpt.mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderSettings() {
  const onConnected = vi.fn()
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ChatGptSettings onConnected={onConnected} />
    </QueryClientProvider>,
  )
  return { onConnected, user: userEvent.setup() }
}

describe('ChatGPT 接続設定', () => {
  it('説明を読んで開閉するだけでは接続を開始せず、キーチェーンの確認を事前に案内する', async () => {
    // Arrange
    const { user } = renderSettings()
    const trigger = await screen.findByRole('button', { name: '接続の手順と利用条件' })

    // Act
    trigger.focus()
    await user.keyboard('{Enter}')

    // Assert
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText(/ボタンを押すと、macOS/)).toBeTruthy()
    expect(screen.getByText(/利用できるモデル・上限・条件/)).toBeTruthy()
    expect(screen.getByText(/auth.openai.com/)).toBeTruthy()
    expect(screen.getByText(/サイドバーの「AIチャット」を開くと/)).toBeTruthy()
    expect(api.prepareChatGpt).not.toHaveBeenCalled()
    expect(api.authorizeChatGpt).not.toHaveBeenCalled()

    // Act
    await user.keyboard(' ')

    // Assert
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('保存済みの接続を再開した場合はブラウザーを開かずモデルを選ぶ', async () => {
    // Arrange
    api.prepareChatGpt.mockResolvedValueOnce(null)
    const { user, onConnected } = renderSettings()
    const button = await screen.findByRole('button', { name: 'Sign in with ChatGPT' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))

    // Act
    await user.click(button)
    await waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1))

    // Assert
    expect(api.prepareChatGpt).toHaveBeenCalledTimes(1)
    expect(api.authorizeChatGpt).not.toHaveBeenCalled()
    expect(api.saveChatGpt).not.toHaveBeenCalled()
  })

  it('TanStack が生成した PKCE URL をブラウザーへ渡し、コールバックを検証して保存する', async () => {
    // Arrange
    let nonce = ''
    let state = ''
    api.authorizeChatGpt.mockImplementation(async (value: string) => {
      const authorization = new URL(value)
      nonce = authorization.searchParams.get('nonce')!
      state = authorization.searchParams.get('state')!
      expect(authorization.searchParams.get('code_challenge_method')).toBe('S256')
      expect(authorization.searchParams.get('agent_name_hint')).toBe('Your App Name')
      return `http://127.0.0.1:32123/auth/callback?code=code&state=${state}&client_id=registered-client`
    })
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json({
        access_token: 'test-access',
        refresh_token: 'test-refresh',
        expires_in: 3600,
        scope: 'chatgpt.tokens.use.direct',
        id_token: `header.${btoa(JSON.stringify({ iss: 'https://auth.openai.com', aud: 'registered-client', nonce }))}.signature`,
      }),
    )
    vi.stubGlobal('fetch', fetchImpl)
    const { onConnected } = renderSettings()
    const button = await screen.findByRole('button', { name: 'Sign in with ChatGPT' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
    const agent = createAgent()

    // Act
    await act(async () => {
      await agent.act({ steps: [{ ref: 'Sign in with ChatGPT', action: 'press' }] })
    })
    await waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1))

    // Assert
    expect(agent.snapshot().some((entry) => entry.label === 'Sign in with ChatGPT')).toBe(true)
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('https://auth.openai.com/api/accounts/oauth/token')
    expect(api.saveChatGpt).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: 'test-access',
        refreshToken: 'test-refresh',
        clientId: 'registered-client',
      }),
    )
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('test-access')
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('test-refresh')
    expect(sessionStorage.getItem('byok:openai:siwc:pending:v1')).toBeNull()
  })

  it('state の異なるコールバックからは資格情報を保存しない', async () => {
    // Arrange
    api.authorizeChatGpt.mockResolvedValue(
      'http://127.0.0.1:32123/auth/callback?code=code&state=wrong',
    )
    const fetchImpl = vi.fn()
    vi.stubGlobal('fetch', fetchImpl)
    const { user } = renderSettings()
    const button = await screen.findByRole('button', { name: 'Sign in with ChatGPT' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))

    // Act
    await user.click(button)
    await screen.findByText(/expired or did not start here/)

    // Assert
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(api.saveChatGpt).not.toHaveBeenCalled()
  })

  it('待機中は中止操作を表示し、中止の API を呼ぶ', async () => {
    // Arrange
    api.authorizeChatGpt.mockImplementation(() => new Promise(() => {}))
    const { user } = renderSettings()
    const button = await screen.findByRole('button', { name: 'Sign in with ChatGPT' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false))
    await user.click(button)
    await waitFor(() => expect(api.authorizeChatGpt).toHaveBeenCalledTimes(1))

    // Act
    await user.click(await screen.findByRole('button', { name: 'サインインを中止' }))

    // Assert
    expect(api.cancelChatGpt).toHaveBeenCalled()
  })

  it('接続済みのときは接続解除をキーボードで実行できる', async () => {
    // Arrange
    api.getChatGptStatus.mockResolvedValue({ connected: true })
    api.disconnectChatGpt.mockResolvedValue(undefined)
    const { user } = renderSettings()
    const button = await screen.findByRole('button', { name: 'ChatGPT の接続を解除' })

    // Act
    button.focus()
    await user.keyboard('{Enter}')

    // Assert
    expect(api.disconnectChatGpt).toHaveBeenCalledTimes(1)
  })
})
