import type { ComponentProps } from 'react'

import { Button as ButtonPrimitive } from '@ui-sdk/react/button'
import { cn } from 'cn'

const variants = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/80',
  outline:
    'border-border hover:bg-input/50 hover:text-foreground dark:bg-input/30 data-open:bg-muted data-open:text-foreground',
  ghost: 'hover:bg-muted hover:text-foreground dark:hover:bg-muted/50',
  destructive:
    'bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40',
}

const sizes = {
  default: "h-7 gap-1 px-2 [&_svg:not([class*='size-'])]:size-3.5",
  sm: "h-6 gap-1 px-2 [&_svg:not([class*='size-'])]:size-3",
  'icon-sm': "size-6 [&_svg:not([class*='size-'])]:size-3",
  'icon-xs': "size-5 rounded-sm [&_svg:not([class*='size-'])]:size-2.5",
}

type ButtonStyle = {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
}

/** ボタンの見た目。ダイアログやメニューの開閉ボタンなど、`Button` 以外の部品にも使う。 */
export function buttonClass({ variant = 'default', size = 'default' }: ButtonStyle = {}) {
  return cn(
    'focus-visible:border-ring focus-visible:ring-ring/30 inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding text-xs/relaxed font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:ring-2 active:not-aria-[haspopup]:translate-y-px data-disabled:pointer-events-none data-disabled:opacity-50 data-pending:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
    variants[variant],
    sizes[size],
  )
}

type ButtonProps = Omit<ComponentProps<typeof ButtonPrimitive>, 'className'> &
  ButtonStyle & { className?: string }

/**
 * ボタン。`type` の既定は `button` なので、フォームの送信には `type="submit"` を渡す。
 * 送信中に無効にするときは `focusableWhenDisabled` も渡し、フォーカスを保つ。
 */
export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <ButtonPrimitive className={cn(buttonClass({ variant, size }), className)} {...props} />
}
