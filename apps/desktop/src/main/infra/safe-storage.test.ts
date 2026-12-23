import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { SecretStorage } from './safe-storage'

vi.mock('electron', () => ({
  safeStorage: { encryptString: (value: string) => Buffer.from(value) },
}))

let dir: string

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'safe-storage-'))
})

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

it('secret の有無を返し、消去すると無い状態に戻る', async () => {
  // Arrange
  const storage = new SecretStorage(dir)

  // Act
  const before = await storage.hasSecret('KEY')
  await storage.storeSecret('KEY', 'value')
  const stored = await storage.hasSecret('KEY')
  await storage.removeSecret('KEY')
  const removed = await storage.hasSecret('KEY')

  // Assert
  expect([before, stored, removed]).toEqual([false, true, false])
})

it('未保存の secret の消去も成功する', async () => {
  // Arrange
  const storage = new SecretStorage(dir)

  // Act & Assert
  await expect(storage.removeSecret('MISSING')).resolves.toBeUndefined()
})
