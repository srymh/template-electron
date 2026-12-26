import * as React from 'react'

import type { Model } from '@repo/ai/shared'

import { createChatSessionsStore } from '../stores/chat-sessions'
import { ChatSessionsProvider, ChatWindowProvider, useChatSessionsStore } from './chat-context'
import { ChatSessionRunner } from './chat-session-provider'
import type { ChatSessionValue } from './chat-session-provider'
import { ChatWindow } from './chat-window'

/**
 * 会話の一覧を持ち、会話ごとに送受信を動かす。チャットのウィンドウを閉じても会話が続くよう、
 * ウィンドウ（`ChatWindow`）の外側で動かす。
 * @param props.defaultModel - 最初の会話のモデル
 */
export function ChatHost({
  children,
  username,
  defaultModel = 'gpt-oss:20b',
}: {
  children: React.ReactNode
  username?: string
  defaultModel?: Model
}) {
  const [store] = React.useState(() => createChatSessionsStore<ChatSessionValue>(defaultModel))
  const [open, setOpen] = React.useState(false)
  const windowState = React.useMemo(() => ({ open, setOpen }), [open])

  return (
    <ChatSessionsProvider value={store}>
      <ChatWindowProvider value={windowState}>
        <ChatSessionRunners />
        {children}
        {open && <ChatWindow username={username} />}
      </ChatWindowProvider>
    </ChatSessionsProvider>
  )
}

function ChatSessionRunners() {
  const sessions = useChatSessionsStore((state) => state.sessions)
  return sessions.map((session) => (
    <ChatSessionRunner key={session.id} id={session.id} model={session.model} />
  ))
}
