import type { ReactNode } from 'react'

import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'

import { Switch } from './switch'

/** 設定のオン・オフ。左に名前と説明、右にスイッチを置く。 */
export function SwitchField({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: ReactNode
  description?: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Field className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <FieldLabel className="block text-sm font-medium">{label}</FieldLabel>
        {description && (
          <FieldDescription className="text-muted-foreground text-sm">
            {description}
          </FieldDescription>
        )}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </Field>
  )
}
