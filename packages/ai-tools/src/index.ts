import type { AiToolGroup } from './group'
import { themeToolGroup } from './theme'
import {
  createTodoToolDef,
  setTodoCompletedToolDef,
  todoToolGroup,
  updateTodoToolDef,
} from './todo'

export type { AiToolDefinitionSummary, AiToolGroup } from './group'
export * from './theme'
export * from './todo'

/** アプリ固有のツールのまとまり。機能を足すときはここに加える。 */
export const aiToolGroups = [
  themeToolGroup,
  todoToolGroup,
] as const satisfies readonly AiToolGroup[]

/** 利用者の承認が要るツールの定義。renderer は承認の表示にこれを使う。 */
export const approvalToolDefinitions = [
  createTodoToolDef,
  updateTodoToolDef,
  setTodoCompletedToolDef,
] as const

/**
 * 外の AI（MCP）の書き込みを自動承認している間、承認を省けるツール。
 * 取り消せない操作や、既存の内容を失う操作は加えない。
 */
export const autoApprovableToolNames: ReadonlySet<string> = new Set([
  createTodoToolDef.name,
  updateTodoToolDef.name,
  setTodoCompletedToolDef.name,
])
