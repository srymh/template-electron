import { describe, expect, it, vi } from 'vitest'

import { CHATGPT_SECRET_KEY } from '@repo/ai/chatgpt'

import { createChatGptStorage } from './chatgpt-storage'

function setup(available: boolean) {
  const secrets = {
    retrieveSecret: vi.fn(async (_key: string) => 'saved'),
    storeSecret: vi.fn(async (_key: string, _value: string) => {}),
    removeSecret: vi.fn(async (_key: string) => {}),
  }
  const canEncrypt = vi.fn(() => available)
  return { secrets, canEncrypt, storage: createChatGptStorage(secrets, canEncrypt) }
}

describe('ChatGPT の暗号化保存と起動中だけの保存', () => {
  it('状態取得と未接続時の読込ではキーチェーンに触れない', async () => {
    // Arrange
    const { secrets, storage, canEncrypt } = setup(true)

    // Act
    const persistent = storage.isPersistent()
    const value = await storage.read()

    // Assert
    expect(persistent).toBeUndefined()
    expect(value).toBeNull()
    expect(canEncrypt).not.toHaveBeenCalled()
    expect(secrets.retrieveSecret).not.toHaveBeenCalled()
  })

  it('明示的な接続開始で保存値を一度だけ読み込み、その後はメモリーを使う', async () => {
    // Arrange
    const { secrets, storage, canEncrypt } = setup(true)

    // Act
    await Promise.all([storage.activate(), storage.activate()])
    const value = await storage.read()
    await storage.read()

    // Assert
    expect(value).toBe('saved')
    expect(storage.isPersistent()).toBe(true)
    expect(canEncrypt).toHaveBeenCalledTimes(1)
    expect(secrets.retrieveSecret).toHaveBeenCalledTimes(1)
  })

  it('暗号化できない環境ではメモリーだけに保存し、再生成すると消える', async () => {
    // Arrange
    const { secrets, storage, canEncrypt } = setup(false)

    // Act
    await storage.activate()
    await storage.write('session-credential')
    const value = await storage.read()
    const restarted = await createChatGptStorage(secrets, canEncrypt).read()

    // Assert
    expect(value).toBe('session-credential')
    expect(restarted).toBeNull()
    expect(storage.isPersistent()).toBe(false)
    expect(secrets.storeSecret).not.toHaveBeenCalled()
    expect(secrets.retrieveSecret).not.toHaveBeenCalled()
    expect(secrets.removeSecret).toHaveBeenCalledWith(CHATGPT_SECRET_KEY)
  })

  it('暗号化が利用できれば既存の secret 保存へ委譲する', async () => {
    // Arrange
    const { secrets, storage } = setup(true)
    await storage.activate()

    // Act
    await storage.write('credential')
    const value = await storage.read()

    // Assert
    expect(storage.isPersistent()).toBe(true)
    expect(secrets.storeSecret).toHaveBeenCalledWith(CHATGPT_SECRET_KEY, 'credential')
    expect(value).toBe('credential')
    expect(secrets.removeSecret).not.toHaveBeenCalled()
  })

  it('保存ファイルがない場合は接続開始後も未接続にする', async () => {
    // Arrange
    const { secrets, storage } = setup(true)
    secrets.retrieveSecret.mockRejectedValueOnce(
      Object.assign(new Error('missing'), { code: 'ENOENT' }),
    )

    // Act
    await storage.activate()
    const missing = await storage.read()

    // Assert
    expect(missing).toBeNull()
  })

  it('復号の失敗を通知し、操作をやり直すと再読込できる', async () => {
    // Arrange
    const { secrets, storage } = setup(true)
    secrets.retrieveSecret.mockRejectedValueOnce(new Error('decrypt failed'))

    // Act / Assert
    await expect(storage.activate()).rejects.toThrow('decrypt failed')
    await storage.activate()
    const restored = await storage.read()
    expect(restored).toBe('saved')
  })

  it('接続開始前に保存値を消去してもキーチェーンの確認を出さない', async () => {
    // Arrange
    const { secrets, storage, canEncrypt } = setup(true)

    // Act
    await storage.clear()
    const value = await storage.read()

    // Assert
    expect(value).toBeNull()
    expect(canEncrypt).not.toHaveBeenCalled()
    expect(secrets.retrieveSecret).not.toHaveBeenCalled()
    expect(secrets.removeSecret).toHaveBeenCalledWith(CHATGPT_SECRET_KEY)
  })
})
