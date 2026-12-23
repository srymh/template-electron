import type { ComponentProps } from 'react'

import { Textarea as TextareaPrimitive } from '@ui-sdk/react/textarea'
import { cn } from 'cn'

type TextareaProps = Omit<ComponentProps<typeof TextareaPrimitive>, 'className'> & {
  className?: string
}

/** 内容に合わせて伸びる複数行の入力欄。 */
export function Textarea({ className, ...props }: TextareaProps) {
  return (
    <TextareaPrimitive
      autoResize
      className={cn(
        'border-input bg-input/20 placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 dark:bg-input/30 field-sizing-content min-h-16 w-full resize-none rounded-md border px-2 py-2 text-sm transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-xs/relaxed',
        className,
      )}
      {...props}
    />
  )
}
