import type { ComponentProps } from 'react'

import { Button as ButtonPrimitive } from '@ui-sdk/react/button'
import { cn } from 'cn'

type ButtonProps = Omit<ComponentProps<typeof ButtonPrimitive>, 'className'> & {
  className?: string
}

/**
 * 主操作のボタン。`type` の既定は `button` なので、フォームの送信には `type="submit"` を渡す。
 * 送信中に無効にするときは `focusableWhenDisabled` も渡し、フォーカスを保つ。
 */
export function Button({ className, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      className={cn(
        'bg-primary text-primary-foreground hover:bg-primary/80 focus-visible:border-ring focus-visible:ring-ring/30 inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-md border border-transparent bg-clip-padding px-2 text-xs/relaxed font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:ring-2 active:translate-y-px data-disabled:pointer-events-none data-disabled:opacity-50 data-pending:opacity-50',
        className,
      )}
      {...props}
    />
  )
}
