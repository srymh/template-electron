import type { ReactNode } from 'react'

import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import type { DialogOpenChangeDetails } from '@ui-sdk/react/dialog'
import { cn } from 'cn'

import { dialogBackdropClass, dialogContentClass } from '../styles/dialog-class'

export { DialogClose } from '@ui-sdk/react/dialog'

/** 画面全体を覆うダイアログ。外側を押しても閉じない（Esc と `actions` のボタンで閉じる）。 */
export function ModalDialog({
  open,
  onOpenChange,
  title,
  description,
  actions,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean, details: DialogOpenChangeDetails) => void
  title: ReactNode
  description: ReactNode
  actions: ReactNode
  children?: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} closeOnOutsidePress={false}>
      <DialogBackdrop className={dialogBackdropClass} />
      <DialogContent className={cn(dialogContentClass, 'max-w-md')}>
        <div className="grid gap-1">
          <DialogTitle className="font-heading text-sm font-medium">{title}</DialogTitle>
          <DialogDescription className="text-muted-foreground text-xs/relaxed">
            {description}
          </DialogDescription>
        </div>
        {children}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{actions}</div>
      </DialogContent>
    </Dialog>
  )
}
