import { MODELS } from '@repo/ai/shared'
import type { Model } from '@repo/ai/shared'
import { SelectField } from '@repo/ui-next/components/select-field'

const options = MODELS.map((model) => ({ value: model, label: model }))

/** 利用可能なチャットモデルから 1 つを選ぶ。 */
export function SelectModel({
  selectedModel,
  setSelectedModel,
  disabled,
}: {
  selectedModel: Model
  setSelectedModel: (model: Model) => void
  disabled?: boolean
}) {
  return (
    <SelectField
      label="モデル"
      value={selectedModel}
      onValueChange={setSelectedModel}
      options={options}
      disabled={disabled}
      className="max-w-48"
    />
  )
}
