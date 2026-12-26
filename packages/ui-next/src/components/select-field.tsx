import type { ReactNode } from 'react'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'

import { popupClass, popupItemClass } from '../styles/popup-class'

export type SelectOption<T extends string> = { value: T; label: string }

/**
 * 1 つを選ぶ選択欄。`label` は画面に出さず、支援技術へ名前を伝えるのに使う。
 * @param props.renderOption - 選択肢の表示を変えるとき
 */
export function SelectField<T extends string>({
  label,
  value,
  onValueChange,
  options,
  className,
  disabled,
  align = 'center',
  renderOption,
}: {
  label: string
  value: T
  onValueChange: (value: T) => void
  options: readonly SelectOption<T>[]
  className?: string
  disabled?: boolean
  align?: 'start' | 'center'
  renderOption?: (option: SelectOption<T>) => ReactNode
}) {
  return (
    <Select<T>
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next)
      }}
      items={[...options]}
    >
      <SelectLabel className="sr-only">{label}</SelectLabel>
      <SelectTrigger
        className={cn(
          'border-input bg-input/20 focus-visible:border-ring focus-visible:ring-ring/30 dark:bg-input/30 dark:hover:bg-input/50 flex h-6 w-fit min-w-0 items-center justify-between gap-1.5 rounded-md border px-2 text-xs/relaxed whitespace-nowrap transition-colors outline-none focus-visible:ring-2 data-disabled:cursor-not-allowed data-disabled:opacity-50',
          className,
        )}
      >
        <SelectValue className="min-w-0 flex-1 truncate text-left" />
        <ChevronDownIcon aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
      </SelectTrigger>
      <SelectContent
        align={align}
        sideOffset={4}
        className={cn(popupClass, 'min-w-(--anchor-width)')}
      >
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className={cn(popupItemClass, 'pr-8')}
          >
            {renderOption ? renderOption(option) : option.label}
            <SelectItemIndicator className="absolute right-2 flex items-center">
              <CheckIcon aria-hidden />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
