import React from 'react'

import type { ChatClientState } from '@tanstack/ai-client'
import { ArrowUpIcon, FileTextIcon, PlusIcon, SquareIcon, XIcon } from 'lucide-react'

import { Button, buttonClass } from '@repo/ui-next/components/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@repo/ui-next/components/menu'
import { Textarea } from '@repo/ui-next/components/textarea'

import type { ChatAttachment } from '../hooks/use-chat-attachment'
import { formatBytes } from '../utils/format-bytes'

export function Composer({
  children,
  onSubmit,
}: {
  children: React.ReactNode
  onSubmit: () => void
}) {
  const handleSubmit: React.SubmitEventHandler = (e) => {
    e.preventDefault()
    onSubmit()
  }

  const handleKeyDown: React.KeyboardEventHandler = (e) => {
    // Ctrl+Enter で送信
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault()
      onSubmit()
    }
  }

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
      <div className="flex w-full flex-col gap-2">{children}</div>
    </form>
  )
}

export function ComposerAttachmentPreview({
  attachment,
  onClear,
}: {
  attachment: ChatAttachment | null
  onClear: () => void
}) {
  if (!attachment) return null

  return (
    <div className="border-border bg-muted/40 text-muted-foreground flex min-w-0 items-center gap-2 rounded border px-2 py-1 text-xs">
      <FileTextIcon className="size-3.5 shrink-0" />
      <span className="truncate">{attachment.name}</span>
      <span className="shrink-0">{formatBytes(attachment.size)}</span>
      <Button
        variant="ghost"
        size="icon-xs"
        className="ml-auto"
        onClick={onClear}
        aria-label="添付を外す"
      >
        <XIcon />
      </Button>
    </div>
  )
}

export function ComposerAttachmentError({ error }: { error: string | null }) {
  if (!error) return null

  return (
    <p role="alert" className="text-destructive text-xs/relaxed">
      {error}
    </p>
  )
}

export function ComposerInputGroup({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-input bg-input/20 has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-ring/30 dark:bg-input/30 flex w-full min-w-0 flex-col items-center rounded-md border transition-colors has-[textarea:focus-visible]:ring-2">
      {children}
    </div>
  )
}

export function ComposerTextarea({
  value,
  status,
  disabled,
  onValueChange,
}: {
  value: string
  status: ChatClientState
  disabled: boolean
  onValueChange: (value: string) => void
}) {
  return (
    <Textarea
      aria-label="メッセージ"
      placeholder={getComposerPlaceholder(status)}
      className="max-h-[200px] min-h-[120px] flex-1 rounded-none border-0 bg-transparent focus-visible:ring-0 dark:bg-transparent"
      value={value}
      onValueChange={(next) => onValueChange(next)}
      disabled={disabled}
    />
  )
}

export function ComposerActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-muted-foreground flex w-full items-center justify-between gap-1 px-2 pb-2">
      {children}
    </div>
  )
}

/** チャット入力欄の添付メニューを表示する。 */
export function ComposerAddMenu({ children }: { children: React.ReactNode }) {
  return (
    <Menu>
      <MenuTrigger aria-label="追加" className={buttonClass({ variant: 'outline' })}>
        <PlusIcon />
      </MenuTrigger>
      <MenuContent className="w-56">{children}</MenuContent>
    </Menu>
  )
}

export function ComposerAttachTextFileItem({
  disabled,
  onClick,
}: {
  disabled: boolean
  onClick: () => void
}) {
  return (
    <MenuItem value="attach-file" disabled={disabled} onSelect={() => onClick()}>
      <FileTextIcon />
      ファイルを添付
    </MenuItem>
  )
}

export function ComposerSendButton({
  disabled,
  isLoading,
}: {
  disabled: boolean
  isLoading: boolean
}) {
  return (
    <Button type="submit" disabled={disabled} aria-label={isLoading ? '停止' : '送信'}>
      {isLoading ? <SquareIcon className="fill-primary-foreground" /> : <ArrowUpIcon />}
    </Button>
  )
}

function getComposerPlaceholder(status: ChatClientState) {
  switch (status) {
    case 'ready':
      return 'メッセージを入力... (Ctrl+Enterで送信)'
    case 'submitted':
      return '送信しました。応答を待っています...'
    case 'streaming':
      return '応答を生成中...'
    case 'error':
      return 'エラーが発生しました。'
    default:
      return 'メッセージを入力...'
  }
}
