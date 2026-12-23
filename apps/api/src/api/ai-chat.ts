import type { StreamChunk, TextOptions } from '@tanstack/ai'

import { chat } from '@repo/ai/chat'
import type { ChatRequest, ChatResponse } from '@repo/ai/chat'
import { clearAiChatSession, ensureAiChatSession } from '@repo/ai/chat/session'
import type { AiChatSession } from '@repo/ai/chat/session'
import type { ChatGptSignIn, ChatGptStatus, Model } from '@repo/ai/shared'
import type { AddListener, ApiInterface, WithCallerKey, WithCallerKeyApi } from '@repo/ipc'

// -----------------------------------------------------------------------------
// 型定義

export const AI_CHAT_API_KEY = 'aiChat' as const
export type AIChatApiKey = typeof AI_CHAT_API_KEY

/** window ごとのセッションと、要求ごとに評価するツール構成の注入契約。 */
export type AiChatContext = {
  /** Electron ホストが注入する ChatGPT 接続。 */
  chatGpt?: {
    /** 利用者の操作後に保存済み接続を復元する。認証が必要なら callback URI を返す。 */
    prepare: () => Promise<string | null>
    authorize: (url: string) => Promise<string>
    cancel: () => void
    save: (signIn: ChatGptSignIn) => Promise<void>
    status: () => Promise<ChatGptStatus>
    disconnect: () => Promise<void>
    accessToken: () => Promise<string>
  }
  getAiChatSession: () => AiChatSession | null
  setAiChatSession: (session: AiChatSession | null) => void
  /** 要求ごとに評価し、その要求でモデルへ渡すツール一覧を返す。 */
  createTools: (model: Model) => TextOptions['tools'] | Promise<TextOptions['tools']>
  /** 要求開始時に評価し、その要求で使うシステムプロンプトを返す。 */
  getSystemPrompts: () => string[]
}

// -----------------------------------------------------------------------------
// インターフェイス定義

export type AiChatApi = ApiInterface<{
  /** 保存済み接続を復元したら null、認証が必要なら一時 callback URI を返す。 */
  prepareChatGpt: () => Promise<string | null>
  /** 既定ブラウザーで認証を開き、戻り先 URL を返す。 */
  authorizeChatGpt: (url: string) => Promise<string>
  /** 待機中の認証を中止する。 */
  cancelChatGpt: () => Promise<void>
  /** 検証済みの資格情報を暗号化して保存する。 */
  saveChatGpt: (signIn: ChatGptSignIn) => Promise<void>
  /** トークンを含まない接続状態を返す。 */
  getChatGptStatus: () => Promise<ChatGptStatus>
  /** このアプリに保存した資格情報を消去する。 */
  disconnectChatGpt: () => Promise<void>
  /** 標準 AG-UI 要求を実行し、id で対応付けた応答を通知する。 */
  chat: (request: ChatRequest & { id: string }) => Promise<void>
  on: {
    chunk: AddListener<ChatResponse>
  }
}>

// -----------------------------------------------------------------------------
// 実装

const createChat =
  <TKey>(getContext: (key: TKey) => AiChatContext): WithCallerKey<AiChatApi['chat'], TKey> =>
  (key) =>
  async (request) => {
    const { getAiChatSession, setAiChatSession, createTools, getSystemPrompts } = getContext(key)
    const { id, ...chatRequest } = request

    const sessionStore = {
      getSession: getAiChatSession,
      setSession: setAiChatSession,
    }
    const session = ensureAiChatSession(sessionStore)

    let settled = false

    const sendChunk = (chunk: StreamChunk) => {
      session.queue.push({ type: 'chunk', id, chunk })
    }
    const sendDone = () => {
      if (settled) return
      settled = true
      session.queue.push({ type: 'done', id })
    }
    const sendError = (error: unknown) => {
      if (settled) return
      settled = true
      session.queue.push({
        type: 'error',
        id,
        error: error instanceof Error ? error.message : String(error),
      })
    }

    try {
      await chat({
        request: chatRequest,
        onChunk: sendChunk,
        onDone: sendDone,
        onError: sendError,
        createTools,
        systemPrompts: getSystemPrompts(),
        getChatGptAccessToken: getContext(key).chatGpt?.accessToken,
      })
    } catch (error) {
      console.error(`${new Date().toISOString()} Error in AiChatApi chat:`, error)
      sendError(error)
    }
  }

/**
 * 呼び出し元キーを受け取って各操作を返すAI チャット API を構成する。
 * @param getContext - 呼び出し元キーに対応する context を取得する関数
 * @returns 各操作をキーに対応する context へ接続する API
 */
export function getAiChatApi<TKey>(
  getContext: (key: TKey) => AiChatContext,
): WithCallerKeyApi<AiChatApi, TKey> {
  const connection = (key: TKey) => {
    const chatGpt = getContext(key).chatGpt
    if (!chatGpt) throw new Error('ChatGPT 接続は Electron 版で利用できます')
    return chatGpt
  }
  return {
    prepareChatGpt: (key) => () => connection(key).prepare(),
    authorizeChatGpt: (key) => (url) => connection(key).authorize(url),
    cancelChatGpt: (key) => async () => {
      connection(key).cancel()
    },
    saveChatGpt: (key) => (signIn) => connection(key).save(signIn),
    getChatGptStatus: (key) => () => connection(key).status(),
    disconnectChatGpt: (key) => () => connection(key).disconnect(),
    chat: createChat(getContext),
    on: {
      chunk: (key) => (listener) => {
        const { getAiChatSession, setAiChatSession } = getContext(key)
        const sessionStore = {
          getSession: getAiChatSession,
          setSession: setAiChatSession,
        }
        const session = ensureAiChatSession(sessionStore)

        ;(async () => {
          for (;;) {
            const resp = await session.queue.shift()
            if (resp == null) {
              break
            }
            listener(resp)
          }
        })().catch((error) => {
          console.error(`${new Date().toISOString()} Error in AiChatApi chunk listener:`, error)
        })

        let disposed = false
        return () => {
          if (disposed) return
          disposed = true
          clearAiChatSession(sessionStore, session)
        }
      },
    },
  }
}
