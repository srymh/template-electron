import type { ReactNode } from 'react'

import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  createToaster,
} from '@ui-sdk/react/toast'
import type { ToastType } from '@ui-sdk/react/toast'
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react'

import { buttonClass } from './button'

/** アプリ全体の通知を出す。表示には `NotificationRegion` が要る。 */
export const notify = createToaster<ReactNode>()

const icons: Partial<Record<ToastType, ReactNode>> = {
  success: <CircleCheckIcon aria-hidden className="size-4 shrink-0" />,
  info: <InfoIcon aria-hidden className="size-4 shrink-0" />,
  warning: <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />,
  error: <OctagonXIcon aria-hidden className="text-destructive size-4 shrink-0" />,
  loading: <Loader2Icon aria-hidden className="size-4 shrink-0 animate-spin" />,
}

/** 通知を出す場所。アプリの根に 1 つだけ置く。重ね方と動きは `styles.css` の `.notification-region`。 */
export function NotificationRegion() {
  return (
    <ToastRegion
      toaster={notify}
      side="bottom"
      align="end"
      aria-label="通知"
      pendingAnnouncement="処理しています"
      className="notification-region"
    >
      {(toast) => (
        <Toast className="notification bg-popover text-popover-foreground focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border shadow-lg outline-none focus-visible:ring-[3px]">
          <div className="flex items-center gap-3 p-4">
            {toast.type ? icons[toast.type] : null}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <ToastTitle className="text-sm font-medium wrap-anywhere" />
              <ToastDescription className="text-muted-foreground text-sm wrap-anywhere" />
            </div>
            {toast.action && (
              <ToastAction className={buttonClass({ variant: 'outline', size: 'sm' })} />
            )}
            {toast.dismissible !== false && (
              <ToastClose
                aria-label="通知を閉じる"
                title="通知を閉じる"
                className={buttonClass({ variant: 'ghost', size: 'icon-sm' })}
              >
                <XIcon aria-hidden />
              </ToastClose>
            )}
          </div>
        </Toast>
      )}
    </ToastRegion>
  )
}
