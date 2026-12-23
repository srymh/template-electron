import { CollapsibleSection } from '@repo/ui-next/components/collapsible-section'

/** チャットの補足情報を、開閉可能な見出しの下に表示する。 */
export function ExpandableSection({
  children,
  title,
}: {
  children: React.ReactNode
  title: string
}) {
  return (
    <CollapsibleSection
      title={title}
      className="bg-muted text-muted-foreground shrink-0 overflow-auto italic"
    >
      {children}
    </CollapsibleSection>
  )
}
