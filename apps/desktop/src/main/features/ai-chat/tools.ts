import type { TextOptions } from '@tanstack/ai'

import { createWebSearchTool } from '@repo/ai/ollama/tools'
import { createChatGptWebSearchTool } from '@repo/ai/openai/tools'
import type { Model } from '@repo/ai/shared'
import { clockToolDef } from '@repo/ai/tools/client/definitions'

import { getAppToolModules } from '../../ai-tools'
import type { AppToolServices } from '../../ai-tools'

/** チャットのツールが必要とする実行環境の能力。 */
type AiChatToolCapabilities = {
  getOllamaApiKey: () => Promise<string | undefined>
  services: AppToolServices
}

/**
 * モデルへ渡すツール一覧を組み立てる。アプリ固有のツールの追加・除外は `getAppToolModules` で行う。
 * client ツールは定義だけを載せ、実行実装は apps/web の features/chat/tools に登録する。
 * @param capabilities - ツールが実行時に参照する能力。secret は実行時まで参照しない
 * @param model - 選択したモデル。ChatGPT では OpenAI の検索を使う
 * @returns 汎用のツールと、アプリ固有のツールの一覧
 */
export function createAiChatTools(
  { getOllamaApiKey, services }: AiChatToolCapabilities,
  model: Model,
): NonNullable<TextOptions['tools']> {
  return [
    clockToolDef,
    model.startsWith('chatgpt/')
      ? createChatGptWebSearchTool()
      : createWebSearchTool(getOllamaApiKey),
    ...getAppToolModules(services).flatMap((module) => module.create()),
  ]
}
