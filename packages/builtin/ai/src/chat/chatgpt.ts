import { refreshChatGptSignIn, saveChatGptSignIn } from '@tanstack/ai-openai/siwc'
import type { ChatGptByokStore } from '@tanstack/ai-openai/siwc'
import { z } from 'zod'

import { chatGptSignInSchema } from './shared/chatgpt'
import type { ChatGptSignIn } from './shared/chatgpt'

/** 暗号化ストレージに保存する ChatGPT 専用の secret 名。 */
export const CHATGPT_SECRET_KEY = 'CHATGPT_SIGN_IN'

/**
 * TanStack の BYOK 保存・更新を main の暗号化ストレージに接続する。
 * 操作を直列化し、更新トークンのローテーションを競合させない。
 * @param storage - 利用可能な資格情報の読込・書込と、任意の消去
 * @param fetchImpl - トークン更新用の通信。省略時は標準 fetch
 * @returns 保存・切断・状態取得と、送信前に更新済みトークンを得る窓口
 */
export function createChatGptCredentials(
  storage: {
    read: () => Promise<string | null>
    write: (value: string) => Promise<void>
    clear?: () => Promise<void>
  },
  fetchImpl: typeof fetch = fetch,
) {
  let tail: Promise<unknown> = Promise.resolve()
  const run = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = tail.then(operation)
    tail = next.catch(() => {})
    return next
  }
  const load = async () =>
    z.record(z.string(), z.string()).parse(JSON.parse((await storage.read()) ?? '{}'))
  const persist = (keys: Record<string, string>) => storage.write(JSON.stringify(keys))
  const keyring = (keys: Record<string, string>): ChatGptByokStore => ({
    keys: () => keys,
    update: (key, value) => {
      keys[key] = value
    },
    clear: (key) => {
      if (key) delete keys[key]
      else for (const key of Object.keys(keys)) delete keys[key]
    },
  })
  return {
    /** @returns トークンを公開しない接続状態。期限は送信前に更新する。 */
    status: () => run(async () => ({ connected: Boolean((await load()).openai) })),
    /**
     * @param signIn - TanStack が検証したサインイン結果
     * @returns 暗号化保存が完了すると解決する
     */
    save: (signIn: ChatGptSignIn) =>
      run(async () => {
        const keys: Record<string, string> = {}
        await saveChatGptSignIn(keyring(keys), chatGptSignInSchema.parse(signIn))
        await persist(keys)
      }),
    /** @returns 保存済み資格情報を消去すると解決する。サーバーでの失効は行わない。 */
    disconnect: () => run(() => (storage.clear ? storage.clear() : persist({}))),
    /** @returns 送信に使うアクセストークン。未接続・更新失敗時は reject する。 */
    accessToken: () =>
      run(async () => {
        const keys = await load()
        const before = JSON.stringify(keys)
        try {
          await refreshChatGptSignIn(keyring(keys), { fetchImpl })
        } finally {
          // 認証拒否時に TanStack が消去した資格情報も保存に反映する。
          if (JSON.stringify(keys) !== before) await persist(keys)
        }
        if (!keys.openai) throw new Error('設定で ChatGPT にサインインしてください')
        return keys.openai
      }),
  }
}
