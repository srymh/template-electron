import { createAsyncQueue } from '@repo/async-queue'
import type { AsyncQueue } from '@repo/async-queue'

import type { ChatResponse } from '../types'

/** window ごとの応答の配送先。複数の会話の応答を 1 つのキューで送り、受け取る側が要求の id で分ける。 */
export type AiChatSession = {
  queue: AsyncQueue<ChatResponse>
}

export type AiChatSessionStore = {
  getSession: () => AiChatSession | null
  setSession: (session: AiChatSession | null) => void
}

export function createAiChatSession(): AiChatSession {
  return { queue: createAsyncQueue<ChatResponse>() }
}

/** 今のセッションを返す。無ければ作る（要求と購読のどちらが先でもよい）。 */
export function ensureAiChatSession(store: AiChatSessionStore): AiChatSession {
  const current = store.getSession()
  if (current) return current
  const session = createAiChatSession()
  store.setSession(session)
  return session
}

export function clearAiChatSession(store: AiChatSessionStore, session: AiChatSession) {
  session.queue.close()

  if (store.getSession() === session) {
    store.setSession(null)
  }
}
