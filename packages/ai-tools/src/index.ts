import type { AiToolGroup } from './group'
import { themeToolGroup } from './theme'

export type { AiToolDefinitionSummary, AiToolGroup } from './group'
export * from './theme'

/** アプリ固有のツールのまとまり。機能を足すときはここに加える。 */
export const aiToolGroups = [themeToolGroup] as const satisfies readonly AiToolGroup[]
