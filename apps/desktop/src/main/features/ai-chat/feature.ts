import type { AiChatSession } from '@repo/ai/chat/session'
import type { AiChatContext } from '@your-app-name/api/ai-chat'

import type { DesktopFeatureFactory } from '../../app/feature'
import { getAiChatSystemPrompts } from './system-prompts'
import { createAiChatTools, getAppToolModules } from './tools'

/**
 * window ごとにセッションを持つチャット機能を生成する。
 * @param host - 保存先・secret・ログを提供するアプリ実行環境
 * @returns チャットのツール構成と window ごとの context を生成する機能
 */
export const createAiChatFeature: DesktopFeatureFactory<AiChatContext> = ({ appRuntime }) => {
  const systemPrompts = getAiChatSystemPrompts(getAppToolModules().map(({ group }) => group))
  const getOllamaApiKey = async () => {
    try {
      return await appRuntime.secretStorage.retrieveSecret('OLLAMA_API_KEY')
    } catch {
      appRuntime.logger.warn('OLLAMA_API_KEY is not set in secret storage')
      return undefined
    }
  }

  return {
    createWindowContext: () => {
      let session: AiChatSession | null = null

      return {
        getAiChatSession: () => {
          return session
        },
        setAiChatSession: (nextSession) => {
          session = nextSession
        },
        createTools: () => createAiChatTools({ getOllamaApiKey }),
        getSystemPrompts: () => systemPrompts,
      }
    },
  }
}
