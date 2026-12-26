import type { TextOptions } from '@tanstack/ai'

import { themeToolGroup, todoToolGroup } from '@repo/ai-tools'
import type { AiToolGroup } from '@repo/ai-tools'
import type { TodoService } from '@repo/todo'

import { createThemeTools } from './theme'
import { createTodoTools } from './todo'

/** アプリ固有のツールが使う、ほかの機能の能力。 */
export type AppToolServices = {
  /** ToDo の service（書き込みを画面へ知らせるもの） */
  getTodoService: () => Promise<TodoService>
}

/** アプリ固有のツールのまとまりと、その実装を作る関数の組。 */
export type AppToolModule = {
  group: AiToolGroup
  create: () => NonNullable<TextOptions['tools']>
}

/**
 * アプリ固有のツールのまとまりを返す。機能を足すときはここに加える。
 * @param services - ツールが使うほかの機能の能力
 * @returns 構成に載せるまとまり（`@repo/ai-tools` の `aiToolGroups` の順）
 */
export function getAppToolModules({ getTodoService }: AppToolServices): AppToolModule[] {
  return [
    { group: themeToolGroup, create: createThemeTools },
    { group: todoToolGroup, create: () => createTodoTools(getTodoService) },
  ]
}
