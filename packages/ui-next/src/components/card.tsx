import { useId } from 'react'
import type { ReactNode } from 'react'

import { cn } from 'cn'

/** 見出しと説明を付けて、関係する設定や情報をまとめる枠。 */
export function Card({
  title,
  description,
  className,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  className?: string
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="bg-card text-card-foreground ring-foreground/10 flex flex-col gap-4 overflow-hidden rounded-lg py-4 text-xs/relaxed ring-1"
    >
      <div className="grid gap-1 px-4">
        <div id={titleId} className="font-heading text-sm font-medium">
          {title}
        </div>
        {description && <div className="text-muted-foreground">{description}</div>}
      </div>
      <div className={cn('space-y-4 px-4', className)}>{children}</div>
    </section>
  )
}
