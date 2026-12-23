import type { ComponentProps } from 'react'

import { Switch as SwitchPrimitive, SwitchThumb } from '@ui-sdk/react/switch'
import { cn } from 'cn'

type SwitchProps = Omit<ComponentProps<typeof SwitchPrimitive>, 'className' | 'children'> & {
  className?: string
}

/** オン・オフの切り替え。`Field` の中に置くか、`aria-label` で名前を付ける。 */
export function Switch({ className, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive
      className={cn(
        'group/switch focus-visible:border-ring focus-visible:ring-ring/30 data-checked:bg-primary bg-input dark:bg-input/80 dark:data-checked:bg-primary inline-flex h-[16.6px] w-[28px] shrink-0 items-center rounded-full border border-transparent transition-all outline-none focus-visible:ring-2 data-disabled:cursor-not-allowed data-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchThumb className="bg-background dark:bg-foreground dark:data-checked:bg-primary-foreground pointer-events-none block size-3.5 rounded-full transition-transform data-checked:translate-x-[calc(100%-2px)]" />
    </SwitchPrimitive>
  )
}
