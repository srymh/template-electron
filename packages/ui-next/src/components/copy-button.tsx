import { useEffect, useState } from 'react'

import { CheckIcon, CopyIcon } from 'lucide-react'

import { Button } from './button'
import { notify } from './notifications'

/** 値をクリップボードへコピーするボタン。`label` はボタンの名前（例: `URL をコピー`）。 */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={() => {
        navigator.clipboard.writeText(value).then(
          () => {
            setCopied(true)
            notify.success('コピーしました')
          },
          () => notify.error('コピーできませんでした'),
        )
      }}
    >
      {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
    </Button>
  )
}
