import { useEffect } from 'react'
import type { ReactNode } from 'react'

import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

import type { Model } from '@repo/ai/shared'

import { useChatModel } from '@/features/chat/components/chat-context'
import { ChatHost } from '@/features/chat/components/chat-host'
import { useChatSession } from '@/features/chat/components/chat-session-provider'
import { chatTools } from '@/features/chat/tools/chat-client-tools'

const useChatMock = vi.hoisted(() => vi.fn())
const apiState = vi.hoisted(() => ({ available: true }))

vi.mock('@tanstack/ai-react', () => ({ useChat: useChatMock }))

vi.mock('@your-app-name/api/renderer', () => ({
  aiChat: {
    get chat() {
      if (!apiState.available) throw new Error('API unavailable')
      return vi.fn()
    },
    on: { chunk: vi.fn() },
  },
}))

afterEach(() => {
  cleanup()
  useChatMock.mockReset()
  apiState.available = true
})

/** Providerが公開したAPIの利用可否を画面から確認する。 */
function SessionAvailability() {
  const session = useChatSession()
  if (!session) return null
  return (
    <output aria-label="チャットAPI">{session.isNotAvailable ? '利用不可' : '利用可能'}</output>
  )
}

/** 開いている会話のモデルを、テストから切り替えられるようにする。 */
let changeModel: (model: Model) => void = () => {}
function ModelChanger() {
  const { setSelectedModel } = useChatModel()
  useEffect(() => {
    changeModel = setSelectedModel
  }, [setSelectedModel])
  return null
}

function Host({ children }: { children?: ReactNode }) {
  return (
    <ChatHost>
      <ModelChanger />
      {children}
    </ChatHost>
  )
}

describe('ChatSessionRunner', () => {
  it('登録済みの client ツール一覧を useChat へ接続する', () => {
    // Arrange
    useChatMock.mockReturnValue({ messages: [], isLoading: false, status: 'ready' })

    // Act
    render(<Host />)

    // Assert
    expect(useChatMock.mock.lastCall?.[0].tools).toEqual(chatTools)
  })

  it('モデルを切り替えると ChatGPT では Ollama の検索定義を除き、Ollama に戻すと復元する', () => {
    // Arrange
    useChatMock.mockReturnValue({ messages: [], isLoading: false, status: 'ready' })
    render(<Host />)
    const ollamaNames = useChatMock.mock.lastCall?.[0].tools.map(
      (tool: { name: string }) => tool.name,
    )

    // Act
    act(() => changeModel('chatgpt/gpt-6-luna'))
    const chatGptNames = useChatMock.mock.lastCall?.[0].tools.map(
      (tool: { name: string }) => tool.name,
    )
    act(() => changeModel('gpt-oss:20b'))
    const restoredNames = useChatMock.mock.lastCall?.[0].tools.map(
      (tool: { name: string }) => tool.name,
    )

    // Assert
    expect(ollamaNames).toContain('webSearch')
    expect(chatGptNames).toEqual(ollamaNames.filter((name: string) => name !== 'webSearch'))
    expect(chatGptNames).not.toContain('web_search')
    expect(restoredNames).toEqual(ollamaNames)
  })

  it('APIが利用可能なら、子要素へ利用可能な状態と安定した接続を提供する', () => {
    // Arrange
    useChatMock.mockReturnValue({ messages: [], isLoading: false, status: 'ready' })
    const { getByLabelText } = render(
      <Host>
        <SessionAvailability />
      </Host>,
    )
    const initialConnection = useChatMock.mock.lastCall?.[0].connection
    const initialThreadId = useChatMock.mock.lastCall?.[0].threadId

    // Act
    act(() => changeModel('gpt-oss:120b-cloud'))
    const displayedAvailability = getByLabelText('チャットAPI').textContent
    const currentConnection = useChatMock.mock.lastCall?.[0].connection

    // Assert
    expect(displayedAvailability).toBe('利用可能')
    expect(currentConnection).toBe(initialConnection)
    expect(initialThreadId).toEqual(expect.any(String))
    expect(useChatMock.mock.lastCall?.[0].threadId).toBe(initialThreadId)
    expect(useChatMock.mock.lastCall?.[0].forwardedProps).toEqual({ model: 'gpt-oss:120b-cloud' })
  })

  it('APIが利用できない場合は、初回表示から子要素へ利用不可を伝える', () => {
    // Arrange
    apiState.available = false
    useChatMock.mockReturnValue({ messages: [], isLoading: false, status: 'ready' })

    // Act
    const { getByLabelText } = render(
      <Host>
        <SessionAvailability />
      </Host>,
    )
    const displayedAvailability = getByLabelText('チャットAPI').textContent

    // Assert
    expect(displayedAvailability).toBe('利用不可')
  })
})
