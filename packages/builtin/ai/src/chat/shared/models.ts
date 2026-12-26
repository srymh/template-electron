import { z } from 'zod'

import { MODELS as OLLAMA_MODELS } from '../ollama/models'
import { CHATGPT_MODELS } from './chatgpt'

/** 接続先を含むモデル一覧。 */
export const MODELS = [...OLLAMA_MODELS, ...CHATGPT_MODELS] as const
/** renderer から要求されたモデルを検証する。 */
export const modelSchema = z.enum(MODELS)
/** チャットで選択可能なモデル。 */
export type Model = z.infer<typeof modelSchema>
