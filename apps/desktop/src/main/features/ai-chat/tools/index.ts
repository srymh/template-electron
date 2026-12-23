import type { TextOptions } from '@tanstack/ai'

import { themeToolGroup } from '@repo/ai-tools'
import type { AiToolGroup } from '@repo/ai-tools'
import { createWebSearchTool } from '@repo/ai/ollama/tools'
import { clockToolDef } from '@repo/ai/tools/client/definitions'

import { createThemeTools } from './theme'

type ChatTools = NonNullable<TextOptions['tools']>

/** チャットのツールが必要とする実行環境の能力。 */
export type AiChatToolCapabilities = {
  getOllamaApiKey: () => Promise<string | undefined>
}

/** アプリ固有のツールのまとまりと、その実装を作る関数の組。 */
export type AppToolModule = {
  group: AiToolGroup
  create: () => ChatTools
}

/**
 * アプリ固有のツールのまとまりを返す。機能を足すときはここに加える。
 * @returns 構成に載せるまとまり（`@repo/ai-tools` の `aiToolGroups` の順）
 */
export function getAppToolModules(): AppToolModule[] {
  return [{ group: themeToolGroup, create: createThemeTools }]
}

/**
 * モデルへ渡すツール一覧を組み立てる。アプリ固有のツールの追加・除外は `getAppToolModules` で行う。
 * client ツールは定義だけを載せ、実行実装は apps/web の features/chat/tools に登録する。
 * @param capabilities - ツールが実行時に参照する能力。secret は実行時まで参照しない
 * @returns 汎用のツールと、アプリ固有のツールの一覧
 */
export function createAiChatTools({ getOllamaApiKey }: AiChatToolCapabilities): ChatTools {
  return [
    clockToolDef,
    createWebSearchTool(getOllamaApiKey),
    ...getAppToolModules().flatMap((module) => module.create()),
  ]
}
