/** ダイアログの、背後を覆う幕と開く面の見た目。 */
export const dialogBackdropClass =
  'fixed inset-0 bg-black/80 transition-opacity duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs'

export const dialogContentClass =
  'bg-popover text-popover-foreground ring-foreground/10 fixed inset-0 m-auto grid h-fit w-full gap-3 rounded-xl p-4 ring-1 transition-[opacity,scale] duration-100 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'
