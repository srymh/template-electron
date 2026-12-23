import { describe, expect, it } from 'vitest'

import { clearAiChatSession, createAiChatSession, ensureAiChatSession } from './ai-chat-session'
import type { AiChatSession, AiChatSessionStore } from './ai-chat-session'

function createSessionStore(): AiChatSessionStore {
  let current: AiChatSession | null = null

  return {
    getSession: () => current,
    setSession: (session) => {
      current = session
    },
  }
}

describe('aiChatSession', () => {
  it('要求と購読が同じセッションを使い、購読前の応答も受け取れる', async () => {
    // Arrange
    const store = createSessionStore()

    // Act
    const chatSession = ensureAiChatSession(store)
    chatSession.queue.push({ type: 'done', id: 'chat-1' })
    const listenerSession = ensureAiChatSession(store)

    // Assert
    expect(listenerSession).toBe(chatSession)
    await expect(listenerSession.queue.shift()).resolves.toEqual({ type: 'done', id: 'chat-1' })
  })

  it('消去すると配送を終え、次は新しいセッションを作る', async () => {
    // Arrange
    const store = createSessionStore()
    const first = ensureAiChatSession(store)

    // Act
    clearAiChatSession(store, first)
    const second = ensureAiChatSession(store)

    // Assert
    await expect(first.queue.shift()).resolves.toBeUndefined()
    expect(second).not.toBe(first)
  })

  it('古いセッションの消去で、今のセッションを外さない', () => {
    // Arrange
    const store = createSessionStore()
    const stale = ensureAiChatSession(store)
    const current = createAiChatSession()
    store.setSession(current)

    // Act
    clearAiChatSession(store, stale)

    // Assert
    expect(store.getSession()).toBe(current)
  })
})
