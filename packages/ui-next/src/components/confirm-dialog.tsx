import type { ComponentProps, ReactNode } from 'react'

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog'
import { cn } from 'cn'

import { dialogBackdropClass, dialogContentClass } from '../styles/dialog-class'
import { buttonClass } from './button'

/**
 * 確認してから実行する操作。取り消せない操作では `danger` にし、説明でもそう伝える。
 * @param props.trigger - 開くボタンの中身
 * @param props.triggerLabel - アイコンだけのボタンにするときの名前
 * @param props.agentConfirm - エージェントに伝える、実行すると何が起きるかの説明
 */
export function ConfirmDialog({
  trigger,
  triggerRender,
  triggerClassName = buttonClass({ variant: 'outline' }),
  triggerLabel,
  title,
  description,
  confirmLabel,
  agentConfirm,
  danger = false,
  disabled,
  onConfirm,
}: {
  trigger: ReactNode
  /** 文中のリンクなど、ボタン以外の要素で開くとき */
  triggerRender?: ComponentProps<typeof AlertDialogTrigger>['render']
  triggerClassName?: string
  triggerLabel?: string
  title: ReactNode
  description: ReactNode
  confirmLabel: ReactNode
  agentConfirm: string
  danger?: boolean
  disabled?: boolean
  onConfirm: () => void
}) {
  return (
    <AlertDialog
      onOpenChange={(open, details) => {
        if (!open && details.returnValue === 'confirm') onConfirm()
      }}
    >
      <AlertDialogTrigger
        render={triggerRender}
        className={triggerClassName}
        aria-label={triggerLabel}
        title={triggerLabel}
        disabled={disabled}
      >
        {trigger}
      </AlertDialogTrigger>
      <AlertDialogBackdrop className={dialogBackdropClass} />
      <AlertDialogContent className={cn(dialogContentClass, 'max-w-xs not-italic sm:max-w-sm')}>
        <div className="grid gap-1">
          <AlertDialogTitle className="font-heading text-sm font-medium">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground text-xs/relaxed wrap-anywhere">
            {description}
          </AlertDialogDescription>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AlertDialogClose className={buttonClass({ variant: 'outline' })}>
            キャンセル
          </AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            data-agent-confirm={agentConfirm}
            className={buttonClass({ variant: danger ? 'destructive' : 'default' })}
          >
            {confirmLabel}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
