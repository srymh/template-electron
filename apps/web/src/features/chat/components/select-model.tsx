import { MODELS } from '@repo/ai/shared'
import type { Model } from '@repo/ai/shared'
import { SelectField } from '@repo/ui-next/components/select-field'

const options = MODELS.map((model) => ({ value: model, label: model }))

/** 利用可能なチャットモデルから 1 つを選ぶ。 */
export function SelectModel({
  selectedModel,
  setSelectedModel,
}: {
  selectedModel: Model
  setSelectedModel: (model: Model) => void
}) {
  return (
    <SelectField
      label="モデル"
      value={selectedModel}
      onValueChange={setSelectedModel}
      options={options}
      className="max-w-48"
    />
  )
}
