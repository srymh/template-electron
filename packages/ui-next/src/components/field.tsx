import type { ComponentProps } from 'react'

import {
  FieldError as FieldErrorPrimitive,
  FieldLabel as FieldLabelPrimitive,
  Field as FieldPrimitive,
} from '@ui-sdk/react/field'
import { cn } from 'cn'

type WithClassName<Props> = Omit<Props, 'className'> & { className?: string }

/** 入力欄をラベルとエラーに結び付ける。`name` は中の入力欄に引き継がれる。 */
export function Field({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldPrimitive>>) {
  return <FieldPrimitive className={cn('flex flex-col gap-2', className)} {...props} />
}

export function FieldLabel({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldLabelPrimitive>>) {
  return (
    <FieldLabelPrimitive
      className={cn('text-xs/relaxed font-medium data-disabled:opacity-50', className)}
      {...props}
    />
  )
}

/** 送信しようとした後に出るエラー。`match` で理由ごとの文言を渡す。 */
export function FieldError({
  className,
  ...props
}: WithClassName<ComponentProps<typeof FieldErrorPrimitive>>) {
  return (
    <FieldErrorPrimitive className={cn('text-destructive text-xs/relaxed', className)} {...props} />
  )
}
