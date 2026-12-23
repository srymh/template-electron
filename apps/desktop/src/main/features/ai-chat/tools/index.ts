import type { TextOptions } from '@tanstack/ai'

import { themeToolGroup, todoToolGroup } from '@repo/ai-tools'
import type { AiToolGroup } from '@repo/ai-tools'
import { createWebSearchTool } from '@repo/ai/ollama/tools'
import type { Model } from '@repo/ai/shared'
import { clockToolDef } from '@repo/ai/tools/client/definitions'
import { createChatGptWebSearchTool } from '@repo/ai/tools/openai'
import type { TodoService } from '@repo/todo'

import { createThemeTools } from './theme'
import { createTodoTools } from './todo'

type ChatTools = NonNullable<TextOptions['tools']>

/** アプリ固有のツールが使う、ほかの機能の能力。 */
export type AiChatToolServices = {
  /** ToDo の service（書き込みを画面へ知らせるもの） */
  getTodoService: () => Promise<TodoService>
}

/** チャットのツールが必要とする実行環境の能力。 */
export type AiChatToolCapabilities = {
  getOllamaApiKey: () => Promise<string | undefined>
  services: AiChatToolServices
}

/** アプリ固有のツールのまとまりと、その実装を作る関数の組。 */
export type AppToolModule = {
  group: AiToolGroup
  create: () => ChatTools
}

/**
 * アプリ固有のツールのまとまりを返す。機能を足すときはここに加える。
 * @param services - ツールが使うほかの機能の能力
 * @returns 構成に載せるまとまり（`@repo/ai-tools` の `aiToolGroups` の順）
 */
export function getAppToolModules({ getTodoService }: AiChatToolServices): AppToolModule[] {
  return [
    { group: themeToolGroup, create: createThemeTools },
    { group: todoToolGroup, create: () => createTodoTools(getTodoService) },
  ]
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
): ChatTools {
  return [
    clockToolDef,
    model.startsWith('chatgpt/')
      ? createChatGptWebSearchTool()
      : createWebSearchTool(getOllamaApiKey),
    ...getAppToolModules(services).flatMap((module) => module.create()),
  ]
}
