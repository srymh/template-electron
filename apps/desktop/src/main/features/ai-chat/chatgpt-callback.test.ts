import { afterEach, describe, expect, it, vi } from 'vitest'

import { createChatGptCallback } from './chatgpt-callback'

const callbacks: ReturnType<typeof createChatGptCallback>[] = []
afterEach(() => {
  for (const callback of callbacks.splice(0)) callback.cancel()
})

function setup(timeout?: number) {
  const openExternal = vi.fn(async (_url: string) => {})
  const callback = createChatGptCallback(openExternal, timeout)
  callbacks.push(callback)
  return { callback, openExternal }
}

function authorizeUrl(redirectUri: string) {
  const url = new URL('https://auth.openai.com/api/accounts/authorize')
  url.search = new URLSearchParams({ redirect_uri: redirectUri, state: 'expected' }).toString()
  return url.toString()
}

describe('ChatGPT loopback callback', () => {
  it('state の不一致を拒否し、正しい callback を受信したら一時サーバーを閉じる', async () => {
    // Arrange
    const { callback, openExternal } = setup()
    const redirectUri = await callback.prepare()
    const waiting = callback.authorize(authorizeUrl(redirectUri))

    // Act
    const invalid = await fetch(`${redirectUri}?state=wrong&code=ignored`)
    const valid = await fetch(`${redirectUri}?state=expected&code=code&client_id=client`)
    const result = await waiting

    // Assert
    expect(new URL(redirectUri).hostname).toBe('127.0.0.1')
    expect(invalid.status).toBe(400)
    expect(valid.status).toBe(200)
    expect(valid.headers.get('cache-control')).toBe('no-store')
    expect(result).toBe(`${redirectUri}?state=expected&code=code&client_id=client`)
    expect(openExternal).toHaveBeenCalledWith(authorizeUrl(redirectUri))
    await expect(fetch(redirectUri)).rejects.toThrow()
  })

  it('認証エラーも renderer に返し、TanStack のエラー処理へ渡す', async () => {
    // Arrange
    const { callback } = setup()
    const redirectUri = await callback.prepare()
    const waiting = callback.authorize(authorizeUrl(redirectUri))

    // Act
    await fetch(`${redirectUri}?state=expected&error=access_denied`)
    const url = new URL(await waiting)

    // Assert
    expect(url.searchParams.get('error')).toBe('access_denied')
  })

  it('中止すると待機を終了し、新しい一時ポートで開始できる', async () => {
    // Arrange
    const { callback } = setup()
    const redirectUri = await callback.prepare()
    const waiting = callback.authorize(authorizeUrl(redirectUri))

    // Act / Assert
    callback.cancel()
    await expect(waiting).rejects.toThrow('中止')
    const next = await callback.prepare()
    expect(new URL(next).pathname).toBe('/auth/callback')
    await expect(fetch(redirectUri)).rejects.toThrow()
  })

  it('タイムアウトで待機を終了する', async () => {
    // Arrange
    const { callback } = setup(30)
    const redirectUri = await callback.prepare()

    // Act / Assert
    await expect(callback.authorize(authorizeUrl(redirectUri))).rejects.toThrow('タイムアウト')
    await expect(fetch(redirectUri)).rejects.toThrow()
  })

  it('OpenAI 以外の URL を既定ブラウザーで開かない', async () => {
    // Arrange
    const { callback, openExternal } = setup()
    await callback.prepare()

    // Act / Assert
    await expect(callback.authorize('https://example.com/')).rejects.toThrow('一致しません')
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('待機中の二重開始を拒否し、ブラウザーを開けなければ待受を閉じる', async () => {
    // Arrange
    const { callback, openExternal } = setup()
    const redirectUri = await callback.prepare()
    openExternal.mockRejectedValueOnce(new Error('ブラウザーを起動できません'))

    // Act / Assert
    await expect(callback.prepare()).rejects.toThrow('進行中')
    await expect(callback.authorize(authorizeUrl(redirectUri))).rejects.toThrow('起動できません')
    await expect(fetch(redirectUri)).rejects.toThrow()
  })
})
