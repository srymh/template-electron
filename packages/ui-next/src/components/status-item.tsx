import type { ReactNode } from 'react'

import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { cn } from 'cn'

import { popupClass } from '../styles/popup-class'
import { buttonClass } from './button'

/**
 * 利用者が気にかけておくべき状態を、起きている間だけ出すボタン。押すと説明と操作を開く。
 * @param props.title - 開いた面の見出しとボタンの名前
 * @param props.label - ボタンに出す短い文字
 * @param props.children - 開いた面の操作（`StatusAction`）
 */
export function StatusItem({
  icon,
  label,
  title,
  description,
  children,
}: {
  icon: ReactNode
  label: string
  title: string
  description: ReactNode
  children?: ReactNode
}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${title}: ${label}`}
        className={buttonClass({ variant: 'destructive', size: 'sm' })}
      >
        {icon}
        {label}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={4}
        className={cn(popupClass, 'grid w-72 gap-2 p-3 text-xs/relaxed')}
      >
        <PopoverTitle className="text-sm font-medium">{title}</PopoverTitle>
        <PopoverDescription className="text-muted-foreground">{description}</PopoverDescription>
        <div className="flex justify-end gap-2">{children}</div>
      </PopoverContent>
    </Popover>
  )
}

/** `StatusItem` の操作。押すと開いた面を閉じる。 */
export function StatusAction({
  onAction,
  children,
}: {
  onAction: () => void
  children: ReactNode
}) {
  return (
    <PopoverClose onClick={onAction} className={buttonClass({ variant: 'outline', size: 'sm' })}>
      {children}
    </PopoverClose>
  )
}
