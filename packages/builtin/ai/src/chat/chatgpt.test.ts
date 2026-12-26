import { describe, expect, it, vi } from 'vitest'

import { createChatGptCredentials } from './chatgpt'

function setup(expiresAt = Date.now() + 3600_000, status = 200) {
  let saved: string | null = null
  const fetchImpl = vi.fn<typeof fetch>(async () =>
    Response.json(
      status === 200
        ? {
            access_token: 'renewed-access',
            refresh_token: 'renewed-refresh',
            expires_in: 3600,
          }
        : { error: 'invalid_grant' },
      { status },
    ),
  )
  const storage = {
    read: async () => saved,
    write: vi.fn(async (value: string) => {
      saved = value
    }),
  }
  const credentials = createChatGptCredentials(storage, fetchImpl)
  const signIn = { clientId: 'client', accessToken: 'access', refreshToken: 'refresh', expiresAt }
  return { credentials, storage, fetchImpl, signIn }
}

describe('ChatGPT credentials', () => {
  it('専用の消去処理があれば、接続解除で書込や読込を呼ばない', async () => {
    // Arrange
    const storage = {
      read: vi.fn(async () => null),
      write: vi.fn(async (_value: string) => {}),
      clear: vi.fn(async () => {}),
    }
    const credentials = createChatGptCredentials(storage)

    // Act
    await credentials.disconnect()

    // Assert
    expect(storage.clear).toHaveBeenCalledTimes(1)
    expect(storage.read).not.toHaveBeenCalled()
    expect(storage.write).not.toHaveBeenCalled()
  })

  it('再起動後も保存値を読み、状態にはトークンを含めない', async () => {
    // Arrange
    const { credentials, storage, signIn, fetchImpl } = setup()
    await credentials.save(signIn)
    const restarted = createChatGptCredentials(storage, fetchImpl)

    // Act
    const status = await restarted.status()
    const accessToken = await restarted.accessToken()

    // Assert
    expect(status).toEqual({ connected: true })
    expect(accessToken).toBe('access')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('同時送信の期限前更新を一度だけ行い、ローテーションした資格情報を保存する', async () => {
    // Arrange
    const { credentials, storage, signIn, fetchImpl } = setup(Date.now() + 60_000)
    await credentials.save(signIn)

    // Act
    const tokens = await Promise.all([credentials.accessToken(), credentials.accessToken()])
    const saved = JSON.parse((await storage.read())!)

    // Assert
    expect(tokens).toEqual(['renewed-access', 'renewed-access'])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('https://auth.openai.com/api/accounts/oauth/token')
    expect(
      new URLSearchParams(fetchImpl.mock.calls[0]?.[1]?.body as string).get('refresh_token'),
    ).toBe('refresh')
    expect(saved.openai).toBe('renewed-access')
    expect(JSON.parse(saved['openai-chatgpt']).refreshToken).toBe('renewed-refresh')
  })

  it('更新を拒否されたら、保存した両トークンを消去する', async () => {
    // Arrange
    const { credentials, storage, signIn } = setup(Date.now(), 401)
    await credentials.save(signIn)

    // Act / Assert
    await expect(credentials.accessToken()).rejects.toThrow('invalid_grant')
    const status = await credentials.status()
    const saved = await storage.read()
    expect(status).toEqual({ connected: false })
    expect(saved).toBe('{}')
  })

  it('一時的な更新エラーでは保存値を保持する', async () => {
    // Arrange
    const { credentials, storage, signIn } = setup(Date.now(), 503)
    await credentials.save(signIn)
    const before = await storage.read()

    // Act / Assert
    await expect(credentials.accessToken()).rejects.toThrow()
    const after = await storage.read()
    expect(after).toBe(before)
  })

  it('接続解除後は送信できず、保存した資格情報も残さない', async () => {
    // Arrange
    const { credentials, storage, signIn } = setup()
    await credentials.save(signIn)

    // Act
    await credentials.disconnect()
    const saved = await storage.read()

    // Assert
    expect(saved).toBe('{}')
    await expect(credentials.accessToken()).rejects.toThrow('サインインしてください')
  })
})
