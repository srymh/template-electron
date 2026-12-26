import type { ToolCallPart } from '@tanstack/ai-client'
import { z } from 'zod'

import { ConfirmDialog } from '@repo/ui-next/components/confirm-dialog'

import { toSafeExternalHref } from '../../utils/to-safe-external-href'
import { ExpandableSection } from '../utils/expandable-section'

const searchMetadataSchema = z.object({
  providerExecuted: z.literal(true),
  sources: z.array(z.object({ url: z.string(), title: z.string().optional() })).optional(),
})

/** OpenAI の検索と参照先を既定で折り畳み、確認後に出典を開く。 */
export function WebSearchContent({ part }: { part: ToolCallPart }) {
  const result = searchMetadataSchema.safeParse('metadata' in part ? part.metadata : undefined)
  const sources = result.success ? (result.data.sources ?? []) : []
  const links = sources.flatMap((source) => {
    const href = toSafeExternalHref(source.url)
    return href && /^https?:/.test(href) ? [{ ...source, href }] : []
  })

  return (
    <section aria-label="OpenAI の Web 検索">
      <ExpandableSection title="Web 検索（OpenAI）">
        {links.length > 0 ? (
          <ul aria-label="検索の参照先" className="flex flex-col gap-1">
            {links.map((source) => (
              <li key={source.href}>
                <ConfirmDialog
                  trigger={source.title || source.href}
                  triggerRender={<span />}
                  triggerClassName="cursor-pointer underline underline-offset-4"
                  title="外部リンクにアクセスしようとしています"
                  description={source.href}
                  confirmLabel="アクセス"
                  agentConfirm={`外部の参照先 ${source.href} を開きます`}
                  onConfirm={() => window.open(source.href, '_blank', 'noopener,noreferrer')}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p>参照先はまだ返されていません。</p>
        )}
      </ExpandableSection>
    </section>
  )
}
