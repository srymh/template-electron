import type { AiToolGroup } from '@repo/ai-tools'

const INTRODUCTION = `あなたは、ユーザーの依頼に正確で役立つ形で応答するアシスタントです。

根拠のない推測を事実のように述べず、確認済みの情報と未確認の情報を分けて答えてください。`

/** Web 検索は、選択したモデルごとに別のツールになる。 */
const WEB_SEARCH_GUIDE =
  'Web 検索（モデルごとに提供される検索ツール）: 公開 Web 上の最新情報や外部情報を確認します。'

const RULES = `内部知識で回答する際には、最新の公開情報で裏取りできていないことや、不確かな点を明示してください。

情報が不足している場合は、必要な確認質問をするか、利用可能なツールで確認してください。ツール結果が空または不十分な場合は、その事実を伝えてください。`

/**
 * チャットの要求に渡すシステムプロンプトを返す。ツールの説明は、まとまりの `guide` から組み立てる。
 * @note 以下の指示に確実に従うわけではないので注意。ミドルウェアで制御するのが望ましい。
 * @param groups - 構成に載せるアプリ固有のツールのまとまり
 * @returns 採用するツールに対応した会話方針の一覧
 */
export function getAiChatSystemPrompts(groups: readonly AiToolGroup[]): string[] {
  const guides = [
    ...groups.flatMap((group) => (group.guide ? [group.guide] : [])),
    WEB_SEARCH_GUIDE,
  ]
  const toolList = guides.map((guide) => `- ${guide}`).join('\n')
  return [`${INTRODUCTION}\n\n利用できる主なツール例:\n\n${toolList}\n\n${RULES}\n`]
}
