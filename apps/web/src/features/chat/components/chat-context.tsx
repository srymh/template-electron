import * as React from 'react'

import { useStore } from 'zustand'

import type { Model } from '@repo/ai/shared'

import type { ChatSessionsState, ChatSessionsStore } from '../stores/chat-sessions'
import type { ChatSessionValue } from './chat-session-provider'

const ChatSessionsContext = React.createContext<ChatSessionsStore<ChatSessionValue> | null>(null)

export const ChatSessionsProvider = ChatSessionsContext.Provider

/** `ChatHost` が持つ会話の一覧から、値を選んで読む。 */
export function useChatSessionsStore<U>(
  selector: (state: ChatSessionsState<ChatSessionValue>) => U,
) {
  const store = React.useContext(ChatSessionsContext)
  if (!store) {
    throw new Error('useChatSessionsStore must be used within <ChatHost />')
  }
  return useStore(store, selector)
}

/** 開いている会話のモデルと、その変更（次に作る会話にも使う）。 */
export function useChatModel(): {
  selectedModel: Model
  setSelectedModel: (model: Model) => void
} {
  const selectedModel = useChatSessionsStore(
    (state) =>
      state.sessions.find((session) => session.id === state.activeId)?.model ?? state.defaultModel,
  )
  const setSelectedModel = useChatSessionsStore((state) => state.setModel)
  return { selectedModel, setSelectedModel }
}

const ChatWindowContext = React.createContext<{
  open: boolean
  setOpen: (open: boolean) => void
} | null>(null)

export const ChatWindowProvider = ChatWindowContext.Provider

/** チャットのウィンドウの開閉。 */
export function useChatWindow() {
  const context = React.useContext(ChatWindowContext)
  if (!context) {
    throw new Error('useChatWindow must be used within <ChatHost />')
  }

  return context
}
