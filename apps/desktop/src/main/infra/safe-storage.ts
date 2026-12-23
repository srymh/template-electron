import fs from 'node:fs/promises'

import { safeStorage } from 'electron'

export class SecretStorage {
  constructor(private rootDir: string) {}

  async hasSecret(key: string): Promise<boolean> {
    try {
      return (await fs.stat(`${this.rootDir}/${key}.enc`)).isFile()
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
      throw error
    }
  }

  async storeSecret(key: string, value: string): Promise<void> {
    const encrypted = safeStorage.encryptString(value)

    // Base64 で保存する場合
    // const encryptedBase64 = encrypted.toString('base64')
    // await fs.writeFile(`${this.rootDir}/${key}.enc`, encryptedBase64, 'utf-8')

    await fs.writeFile(`${this.rootDir}/${key}.enc`, encrypted)
  }

  async retrieveSecret(key: string): Promise<string> {
    // Base64 で保存している場合
    // const encryptedBase64 = await fs.readFile(`${this.rootDir}/${key}.enc`, 'utf-8')
    // const encryptedBuffer = Buffer.from(encryptedBase64, 'base64')

    const encryptedBuffer = await fs.readFile(`${this.rootDir}/${key}.enc`)
    const decrypted = safeStorage.decryptString(encryptedBuffer)
    return decrypted
  }

  /**
   * 保存済みの secret を消去する。未保存の場合も成功する。
   * @param key - 消去する secret 名
   * @returns ファイルを消去すると解決する
   */
  async removeSecret(key: string): Promise<void> {
    await fs.rm(`${this.rootDir}/${key}.enc`, { force: true })
  }
}
