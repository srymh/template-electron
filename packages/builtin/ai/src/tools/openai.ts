import { webSearchTool } from '@tanstack/ai-openai/tools'

/**
 * ChatGPT の応答生成中に OpenAI が実行する Web 検索を構成する。
 * @returns モデルへ渡す検索定義。実行と認証は Responses API に委ねる
 */
export function createChatGptWebSearchTool() {
  return webSearchTool({ type: 'web_search' })
}
