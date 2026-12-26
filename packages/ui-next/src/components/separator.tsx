import type { ComponentProps } from 'react'

import { Separator as SeparatorPrimitive } from '@ui-sdk/react/separator'
import { cn } from 'cn'

type SeparatorProps = Omit<ComponentProps<typeof SeparatorPrimitive>, 'className'> & {
  className?: string
}

/** 横の区切り線。 */
export function Separator({ className, ...props }: SeparatorProps) {
  return (
    <SeparatorPrimitive className={cn('bg-border h-px w-full shrink-0', className)} {...props} />
  )
}
