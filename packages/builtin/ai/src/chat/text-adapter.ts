import { createOpenaiChat } from '@tanstack/ai-openai'

import { adapters } from './ollama/adapters'
import { modelSchema as ollamaModelSchema } from './ollama/models'
import { modelSchema } from './shared/models'

/** ホストが提供する ChatGPT の認証能力。未接続の場合は reject する。 */
export type TextAdapterDependencies = {
  getChatGptAccessToken?: () => Promise<string>
}

/**
 * モデルを検証し、接続設定を作る。
 * @param model - 接続先を含むモデル ID
 * @param dependencies - 送信前に更新済みのアクセストークンを取得する能力
 * @returns アダプタと接続先に必要なモデルオプション
 * @throws 未対応モデルや未接続、トークン更新の失敗時は reject する
 */
export async function resolveTextAdapter(
  model: unknown,
  { getChatGptAccessToken }: TextAdapterDependencies = {},
) {
  const selected = modelSchema.parse(model)
  if (selected === 'chatgpt/gpt-6-luna') {
    if (!getChatGptAccessToken) throw new Error('設定で ChatGPT にサインインしてください')
    return {
      adapter: createOpenaiChat('gpt-6-luna', await getChatGptAccessToken()),
      modelOptions: { store: false as const },
    }
  }
  return {
    adapter: adapters[ollamaModelSchema.parse(selected)](),
    modelOptions: undefined,
  }
}
