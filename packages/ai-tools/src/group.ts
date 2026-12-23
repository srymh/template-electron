/** ツールのまとまりが持つ定義の、一覧と照合に使う部分。 */
export type AiToolDefinitionSummary = {
  readonly name: string
  readonly needsApproval?: boolean
}

/** 1 つの機能に属する、アプリ固有の AI ツールのまとまり。実装は desktop の main が持つ。 */
export type AiToolGroup = {
  readonly id: string
  readonly definitions: readonly AiToolDefinitionSummary[]
  /** システムプロンプトに載せる使い方。ツール名はバッククォートで囲む。省くと載せない。 */
  readonly guide?: string
}
