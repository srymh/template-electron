import type { ComponentProps } from 'react'

import {
  MenuContent as MenuContentPrimitive,
  MenuItem as MenuItemPrimitive,
} from '@ui-sdk/react/menu'
import { cn } from 'cn'

import { popupClass, popupItemClass } from '../styles/popup-class'

export { Menu, MenuTrigger } from '@ui-sdk/react/menu'

type WithClassName<Props> = Omit<Props, 'className'> & { className?: string }

export function MenuContent({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuContentPrimitive>>) {
  return (
    <MenuContentPrimitive
      align="start"
      sideOffset={4}
      className={cn(popupClass, className)}
      {...props}
    />
  )
}

export function MenuItem({
  className,
  ...props
}: WithClassName<ComponentProps<typeof MenuItemPrimitive>>) {
  return <MenuItemPrimitive className={cn(popupItemClass, className)} {...props} />
}
