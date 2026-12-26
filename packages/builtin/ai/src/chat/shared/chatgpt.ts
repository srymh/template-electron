import { z } from 'zod'

/** サインイン完了時だけ renderer から main に渡す資格情報。 */
export const chatGptSignInSchema = z.object({
  clientId: z.string().min(1),
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number().finite().positive(),
})

/** 暗号化して保存する ChatGPT の資格情報。 */
export type ChatGptSignIn = z.infer<typeof chatGptSignInSchema>

/** トークン自体を含まない接続状態。 */
export type ChatGptStatus = {
  connected: boolean
  /** false の場合はアプリを終了すると資格情報が消える。 */
  persistent?: boolean
}

/** ChatGPT 接続と通常の Ollama 接続を区別するモデル ID。 */
export const CHATGPT_MODELS = ['chatgpt/gpt-6-luna'] as const
