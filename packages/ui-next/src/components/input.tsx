import type { ComponentProps } from 'react'

import { Input as InputPrimitive } from '@ui-sdk/react/input'
import { cn } from 'cn'

type InputProps = Omit<ComponentProps<typeof InputPrimitive>, 'className'> & {
  className?: string
}

/** 1 行の入力欄。ラベルやエラーと結び付けるときは `Field` の中に置く。 */
export function Input({ className, ...props }: InputProps) {
  return (
    <InputPrimitive
      className={cn(
        'border-input bg-input/20 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 h-7 w-full min-w-0 rounded-md border px-2 py-0.5 text-sm transition-colors outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-2 md:text-xs/relaxed',
        className,
      )}
      {...props}
    />
  )
}
