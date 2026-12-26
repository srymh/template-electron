import { Separator } from '@repo/ui-next/components/separator'

import { useChatModel } from './chat-context'
import { useChatSession } from './chat-session-provider'
import type { ChatSessionValue } from './chat-session-provider'
import { ChatSessionToolbar } from './chat-session-toolbar'
import {
  ComposerAttachmentPreview,
  Composer,
  ComposerActions,
  ComposerAttachmentError,
  ComposerInputGroup,
  ComposerSendButton,
  ComposerTextarea,
  ComposerAddMenu,
  ComposerAttachTextFileItem,
} from './composer'
import { MessageBody, MessageHeader, MessageParts, Messages } from './message'
import { NotImplementedPartContent } from './parts/not-implemented-part-content'
import { TextContent } from './parts/text-content'
import { ThinkingContent } from './parts/thinking-content'
import { ToolCallContent } from './parts/tool-call-content'
import { ToolResultContent } from './parts/tool-result-content'
import { WebSearchContent } from './parts/web-search-content'
import { SelectModel } from './select-model'

/** 開いている会話のメッセージ一覧と入力欄を表示し、添付・送信・生成停止の操作を接続する。 */
export function Chat({ username }: { username?: string }) {
  const session = useChatSession()
  if (!session) return null

  // 会話を切り替えたら、入力欄やスクロールの位置を会話ごとに作り直す
  return <ChatSession key={session.id} session={session} username={username || 'あなた'} />
}

function ChatSession({ session, username }: { session: ChatSessionValue; username: string }) {
  const { selectedModel, setSelectedModel } = useChatModel()
  const { isNotAvailable, composer, messages, isLoading, status, error, interrupts, resuming } =
    session

  const {
    input,
    setInput,
    attachmentFile,
    attachmentError,
    selectAttachment,
    clearAttachment,
    isSending,
    submit,
  } = composer
  const isAwaitingInterrupt = interrupts.length > 0 || resuming

  const disabledInput = isLoading || isSending || isNotAvailable || isAwaitingInterrupt
  const disabledSubmit =
    isNotAvailable || (!isLoading && (isAwaitingInterrupt || isSending || !input.trim()))

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
      <div className="flex shrink-0 justify-between gap-2">
        <ChatSessionToolbar />
        <SelectModel
          selectedModel={selectedModel}
          setSelectedModel={setSelectedModel}
          disabled={isLoading}
        />
      </div>

      <Messages messages={messages}>
        {(message) => (
          <>
            <MessageHeader message={message} username={username} />
            <Separator />
            <MessageBody>
              <MessageParts messageParts={message.parts}>
                {(part) => {
                  switch (part.type) {
                    case 'text':
                      return <TextContent part={part} />

                    case 'thinking':
                      return <ThinkingContent part={part} />

                    case 'tool-call':
                      if (part.name === 'web_search') return <WebSearchContent part={part} />

                      return (
                        <ToolCallContent
                          part={part}
                          approval={interrupts
                            .filter((interrupt) => interrupt.kind === 'tool-approval')
                            .find((interrupt) => interrupt.toolCallId === part.id)}
                          resuming={resuming}
                        />
                      )

                    case 'tool-result':
                      return <ToolResultContent part={part} />

                    case 'image':
                      return <NotImplementedPartContent part={part} />

                    case 'document':
                      return <NotImplementedPartContent part={part} />

                    case 'audio':
                      return <NotImplementedPartContent part={part} />

                    case 'video':
                      return <NotImplementedPartContent part={part} />

                    case 'structured-output':
                      return <NotImplementedPartContent part={part} />

                    default:
                      return <NotImplementedPartContent part={part} />
                  }
                }}
              </MessageParts>
            </MessageBody>
          </>
        )}
      </Messages>

      {/* 送信拒否と、SDK が受信したストリーム・IPC エラーの詳細を示す。 */}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error.message}
        </p>
      )}

      <Composer onSubmit={submit}>
        <ComposerAttachmentPreview attachment={attachmentFile} onClear={clearAttachment} />
        <ComposerAttachmentError error={attachmentError} />
        <ComposerInputGroup>
          <ComposerTextarea
            value={input}
            status={status}
            disabled={disabledInput}
            onValueChange={setInput}
          />
          <ComposerActions>
            <ComposerAddMenu>
              <ComposerAttachTextFileItem disabled={disabledInput} onClick={selectAttachment} />
            </ComposerAddMenu>
            <ComposerSendButton isLoading={isLoading} disabled={disabledSubmit} />
          </ComposerActions>
        </ComposerInputGroup>
      </Composer>
    </div>
  )
}
