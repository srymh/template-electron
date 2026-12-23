import { describe, expect, it } from 'vitest'

import { createChatSessionsStore } from './chat-sessions'
import type { ChatSessionSnapshot } from './chat-sessions'

const snapshot = (id: string, isEmpty: boolean): ChatSessionSnapshot => ({
  id,
  isEmpty,
  title: isEmpty ? null : '質問',
  isLoading: false,
})

describe('createChatSessionsStore', () => {
  it('新しい会話は前回のモデルで作り、中身のない会話があればそれを開き直す', () => {
    // Arrange
    const store = createChatSessionsStore('gpt-oss:20b')
    const first = store.getState().activeId
    store.getState().publish(first, snapshot(first, false))
    store.getState().setModel('gpt-oss:120b-cloud')

    // Act
    store.getState().create()
    const second = store.getState().activeId
    store.getState().select(first)
    store.getState().create()
    const reopened = store.getState().activeId

    // Assert
    expect(second).not.toBe(first)
    expect(store.getState().sessions.map((session) => session.model)).toEqual([
      'gpt-oss:120b-cloud',
      'gpt-oss:120b-cloud',
    ])
    expect(reopened).toBe(second)
    expect(store.getState().sessions).toHaveLength(2)
  })

  it('開いている会話を閉じると隣の会話を開き、最後の 1 つを閉じると新しい会話を始める', () => {
    // Arrange
    const store = createChatSessionsStore('gpt-oss:20b')
    const first = store.getState().activeId
    store.getState().publish(first, snapshot(first, false))
    store.getState().create()
    const second = store.getState().activeId

    // Act
    store.getState().close(second)
    const afterClosingSecond = store.getState().activeId
    store.getState().close(first)
    const { sessions, activeId, snapshots } = store.getState()

    // Assert
    expect(afterClosingSecond).toBe(first)
    expect(sessions).toHaveLength(1)
    expect(activeId).not.toBe(first)
    expect(activeId).toBe(sessions[0]!.id)
    expect(snapshots[first]).toBeUndefined()
  })

  it('閉じた会話からの書き込みは受け付けない', () => {
    // Arrange
    const store = createChatSessionsStore('gpt-oss:20b')
    const first = store.getState().activeId
    store.getState().publish(first, snapshot(first, false))
    store.getState().create()
    store.getState().close(first)

    // Act
    store.getState().publish(first, snapshot(first, false))

    // Assert
    expect(store.getState().snapshots[first]).toBeUndefined()
  })
})
