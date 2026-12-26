import { safeStorage } from 'electron'

import type { AiChatSession } from '@repo/ai/chat/session'
import { createChatGptCredentials } from '@repo/ai/chatgpt'
import type { AiChatContext } from '@your-app-name/api/ai-chat'

import { getAppToolModules } from '../../ai-tools'
import type { AppToolServices } from '../../ai-tools'
import type { AppHost, DesktopFeature } from '../../app/feature'
import { createChatGptCallback } from './chatgpt-callback'
import { createChatGptStorage } from './chatgpt-storage'
import { getAiChatSystemPrompts } from './system-prompts'
import { createAiChatTools } from './tools'

export type AiChatFeatureOptions = {
  /** アプリ固有のツールが使う、ほかの機能の能力 */
  services: AppToolServices
  /** OS の既定ブラウザーで認証を開く能力 */
  openExternal: (url: string) => Promise<void>
}

/**
 * window ごとにセッションを持つチャット機能を生成する。
 * @param host - 保存先・secret・ログを提供するアプリ実行環境
 * @param options - ツールが使うほかの機能の能力と、認証を開く能力
 * @returns チャットのツール構成と window ごとの context を生成する機能
 */
export function createAiChatFeature(
  { appRuntime }: AppHost,
  { services, openExternal }: AiChatFeatureOptions,
): DesktopFeature<AiChatContext> {
  const credentialStorage = createChatGptStorage(
    appRuntime.secretStorage,
    () =>
      safeStorage.isEncryptionAvailable() &&
      (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text'),
  )
  const credentials = createChatGptCredentials(credentialStorage)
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
    createWindowContext: ({ win }) => {
      let session: AiChatSession | null = null
      let callback: ReturnType<typeof createChatGptCallback> | undefined
      const getCallback = () => {
        if (!callback) {
          callback = createChatGptCallback(openExternal)
          win.once('closed', callback.cancel)
          appRuntime.addDispose(callback.cancel)
        }

        return callback
      }

      return {
        chatGpt: {
          ...credentials,
          status: async () => ({
            ...(await credentials.status()),
            persistent: credentialStorage.isPersistent(),
          }),
          prepare: async () => {
            await credentialStorage.activate()
            if ((await credentials.status()).connected) return null
            return getCallback().prepare()
          },
          authorize: (url) => getCallback().authorize(url),
          cancel: () => callback?.cancel(),
        },
        getAiChatSession: () => {
          return session
        },
        setAiChatSession: (nextSession) => {
          session = nextSession
        },
        createTools: (model) => createAiChatTools({ getOllamaApiKey, services }, model),
        getSystemPrompts: () => systemPrompts,
      }
    },
  }
}
