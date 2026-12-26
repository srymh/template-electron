import type { ReactNode } from 'react'

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible'
import { cn } from 'cn'
import { ChevronDownIcon } from 'lucide-react'

/** 見出しを押すと開く、枠付きの折りたたみ。既定では閉じている。 */
export function CollapsibleSection({
  title,
  className,
  children,
}: {
  title: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Collapsible className={cn('w-full rounded-md border', className)}>
      <CollapsibleTrigger className="group focus-visible:ring-ring/30 flex w-full items-start justify-between gap-6 rounded-md px-2 py-1 text-left text-xs/relaxed font-medium outline-none hover:underline focus-visible:ring-2">
        {title}
        <ChevronDownIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 group-data-open:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsiblePanel className="h-(--collapsible-panel-height) overflow-hidden px-2 text-xs/relaxed transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0">
        <div className="pb-4">{children}</div>
      </CollapsiblePanel>
    </Collapsible>
  )
}
