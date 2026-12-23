import type { AiChatSession } from '@repo/ai/chat/session'
import type { AiChatContext } from '@your-app-name/api/ai-chat'

import type { AppHost, DesktopFeature } from '../../app/feature'
import { getAiChatSystemPrompts } from './system-prompts'
import { createAiChatTools, getAppToolModules } from './tools'
import type { AiChatToolServices } from './tools'

/**
 * window ごとにセッションを持つチャット機能を生成する。
 * @param host - 保存先・secret・ログを提供するアプリ実行環境
 * @param services - ツールが使うほかの機能の能力
 * @returns チャットのツール構成と window ごとの context を生成する機能
 */
export function createAiChatFeature(
  { appRuntime }: AppHost,
  services: AiChatToolServices,
): DesktopFeature<AiChatContext> {
  const systemPrompts = getAiChatSystemPrompts(
    getAppToolModules(services).map(({ group }) => group),
  )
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
        createTools: () => createAiChatTools({ getOllamaApiKey, services }),
        getSystemPrompts: () => systemPrompts,
      }
    },
  }
}
