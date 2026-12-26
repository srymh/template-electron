import * as React from 'react'

import type { ChatClientState, UIMessage } from '@tanstack/ai-client'
import { useChat } from '@tanstack/ai-react'

import { aiChatAdapter } from '@repo/ai/react'
import type { Model } from '@repo/ai/shared'
import { aiChat } from '@your-app-name/api/renderer'

import { getChatTools } from '@/features/chat/tools/chat-client-tools'
import type { chatTools } from '@/features/chat/tools/chat-client-tools'

import { isChatAttachmentTextPart } from '../hooks/use-chat-attachment'
import { useChatDraft } from '../hooks/use-chat-draft'
import type { ChatSessionSnapshot } from '../stores/chat-sessions'
import { useChatSessionsStore } from './chat-context'

/** このチャットが扱うツールの型に結び付いた送受信状態。 */
type ChatState = ReturnType<typeof useChat<typeof chatTools>>

/** 会話の送受信状態と下書き。会話ごとに `ChatSessionRunner` が持つ。 */
export type ChatSessionValue = ChatSessionSnapshot & {
  isNotAvailable: boolean
  composer: ReturnType<typeof useChatDraft>['state'] & { submit: () => Promise<void> }
  // ツールのジェネリクスをアプリ全体に配管することなく変更できるように、
  // これらは意図的に広く保ちます。
  messages: ReadonlyArray<UIMessage>
  stop: () => void
  status: ChatClientState
  error: ChatState['error']
  interrupts: ChatState['interrupts']
  resuming: boolean
}

/**
 * 1 つの会話のチャット API とクライアントツールを接続し、送受信状態を会話の一覧へ書き込む。
 * 画面を出していない会話も動き続ける（生成・下書きを保つ）よう、`ChatHost` が会話ごとに置く。
 */
export function ChatSessionRunner({ id, model }: { id: string; model: Model }) {
  const publish = useChatSessionsStore((state) => state.publish)
  const [threadId] = React.useState(() => crypto.randomUUID())
  const draft = useChatDraft()
  // 接続と利用可否を一緒に初期化し、描画中のrefの読み書きを避ける。
  const [{ connection, isNotAvailable }] = React.useState(() => {
    try {
      const {
        chat,
        on: { chunk },
      } = aiChat
      return { connection: aiChatAdapter({ chat, addListener: chunk }), isNotAvailable: false }
    } catch {
      return {
        isNotAvailable: true,
        connection: {
          async *connect() {
            // APIが利用できない環境ではチャットの応答を生成しない。
          },
        },
      }
    }
  })

  const tools = React.useMemo(() => getChatTools(model), [model])
  const chat = useChat({
    threadId,
    connection,
    tools,
    forwardedProps: {
      model,
    },
    onResponse: draft.onResponse,
    onError: draft.onError,
  })

  const submit = async () => {
    // 承認後の続きの生成も停止できるよう、停止を通常送信の制約より先に扱う。
    if (chat.isLoading) {
      chat.stop()
      return
    }
    if (isNotAvailable || chat.resuming || chat.interrupts.length > 0) return
    await draft.sendDraft(chat.sendMessage)
  }

  const value: ChatSessionValue = {
    id,
    isEmpty: chat.messages.length === 0 && !draft.state.input && !draft.state.attachmentFile,
    title: sessionTitle(chat.messages),
    isNotAvailable,
    composer: { ...draft.state, submit },
    messages: chat.messages,
    isLoading: chat.isLoading,
    stop: chat.stop,
    status: chat.status,
    error: draft.state.error,
    interrupts: chat.interrupts,
    resuming: chat.resuming,
  }

  // 描画のたびに書き込む。読む側（画面）は会話の一覧を購読し、この部品は購読しないので循環しない
  React.useLayoutEffect(() => publish(id, value))

  // 会話を閉じたら、生成を止める
  const stopRef = React.useRef(chat.stop)
  React.useLayoutEffect(() => {
    stopRef.current = chat.stop
  })
  React.useEffect(() => () => stopRef.current?.(), [])

  return null
}

/**
 * 開いている会話の入力と送受信状態を取得する。
 * @returns 会話の状態。会話が最初の描画を終えるまでは `null`
 * @throws `ChatHost` の外から呼び出した場合
 */
export function useChatSession(): ChatSessionValue | null {
  return useChatSessionsStore((state) => state.snapshots[state.activeId] ?? null)
}

/** 最初に送った文の 1 行目を、会話の名前にする。 */
function sessionTitle(messages: ReadonlyArray<UIMessage>): string | null {
  for (const message of messages) {
    if (message.role !== 'user') continue
    for (const part of message.parts) {
      if (part.type !== 'text' || isChatAttachmentTextPart(part)) continue
      const line = part.content.trim().split('\n')[0]?.trim()
      if (line) return line
    }
  }
  return null
}
