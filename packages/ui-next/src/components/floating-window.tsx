import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'

import { createChange, createMove, createResize, definePrimitive, live } from '@ui-sdk/core'
import type { MoveDraft, ResizeBox, ResizeDraft, ResizeHandle } from '@ui-sdk/core'
import { createParts } from '@ui-sdk/react/primitive'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'

import { Button } from './button'

export type WindowBox = Pick<ResizeBox, 'x' | 'y' | 'width' | 'height'>

type Size = Pick<ResizeBox, 'width' | 'height'>

type WindowOptions = {
  box: ResizeBox
  onBoxChange: (box: ResizeBox) => void
  area: Size
  minimum: Size
}

/**
 * ウィンドウを、置ける範囲の中に収める。
 * @param box - 希望する位置と大きさ
 * @param area - 置ける範囲の大きさ
 * @param minimum - 最小の大きさ。範囲の方が小さければ範囲を優先する
 */
export function fitWindowBox(box: ResizeBox, area: Size, minimum: Size): ResizeBox {
  const width = Math.min(area.width, Math.max(minimum.width, box.width))
  const height = Math.min(area.height, Math.max(minimum.height, box.height))
  return {
    x: Math.max(0, Math.min(area.width - width, box.x)),
    y: Math.max(0, Math.min(area.height - height, box.y)),
    width,
    height,
  }
}

const floatingWindow = definePrimitive({
  name: 'floating-window',
  options: {
    box: 'value',
    onBoxChange: 'callback',
    area: 'value',
    minimum: 'value',
  },
  controlled: ['box'],
  state: (options: WindowOptions) => ({
    box: options.box,
    positions: { window: { x: options.box.x, y: options.box.y } },
    resizing: null as ResizeDraft | null,
    moving: null as MoveDraft | null,
  }),
  sync: (options) => ({
    box: options.box,
    positions: { window: { x: options.box.x, y: options.box.y } },
  }),
  live: ['moving', 'resizing'],
  api: (context) => {
    const change = createChange(context)
    const move = createMove(context, {
      key: 'positions',
      draft: 'moving',
      set: (positions, details) =>
        change('box', { ...context.store.get().box, ...positions.window }, details),
      step: () => 8,
      bounds: () => {
        const { area } = context.options()
        const { box } = context.store.get()
        return { minX: 0, minY: 0, maxX: area.width - box.width, maxY: area.height - box.height }
      },
      message: ({ at }) => `ウィンドウを (${at.x}, ${at.y}) へ移動しました`,
    })
    const resize = createResize(context, {
      boxes: (state) => ({ window: state.box }),
      draft: 'resizing',
      set: (boxes, details) => change('box', boxes.window, details),
      bounds: () => ({
        left: 0,
        top: 0,
        right: context.options().area.width,
        bottom: context.options().area.height,
      }),
      min: () => {
        const { area, minimum } = context.options()
        return {
          width: Math.min(area.width, minimum.width),
          height: Math.min(area.height, minimum.height),
        }
      },
      largeStep: () => 16,
      message: ({ box }) => `ウィンドウを ${box.width} × ${box.height} に変更しました`,
    })

    const updateBox = (patch: Partial<ResizeBox>) => {
      const { area, minimum } = context.options()
      if (Object.values(patch).some((value) => !Number.isFinite(value))) return false
      return resize.resizeTo(
        'window',
        fitWindowBox({ ...context.store.get().box, ...patch }, area, minimum),
      )
    }

    return {
      move,
      resize,
      moveTo: (x: number, y: number) => updateBox({ x, y }),
      resizeTo: (width: number, height: number) => updateBox({ width, height }),
    }
  },
  slots: (slot) => ({
    root: slot({
      attrs: (state, { api }) => ({ style: api.resize.boxStyle(state, 'window') }),
      live: live((state, { api }) => ({
        style: api.move.style(state, 'window') ?? api.resize.style(state, 'window'),
      })),
    }),
    title: slot({
      attrs: (_state, { api }) => api.resize.handleAttrs('move'),
      on: {
        pointerdown: (event, { api, el }) => {
          const pointer = event as PointerEvent
          if (el && pointer.button === 0) api.move.pointerdown(pointer, 'window', el)
        },
        keydown: (event, { api }) => {
          api.move.keydown(event as KeyboardEvent, 'window')
        },
      },
    }),
    handle: slot<{ value: ResizeHandle }>({
      props: { value: 'string' },
      attrs: (_state, { api, props }) => api.resize.handleAttrs(props.value),
      on: {
        pointerdown: (event, { api, el, props }) => {
          const pointer = event as PointerEvent
          if (el && pointer.button === 0) api.resize.pointerdown(pointer, 'window', props.value, el)
        },
        keydown: (event, { api, props }) => {
          api.resize.keydown(event as KeyboardEvent, 'window', props.value)
        },
      },
    }),
  }),
  agent: { actions: ['moveTo', 'resizeTo'] },
})

const {
  Root: WindowRoot,
  Title: WindowTitle,
  Handle: WindowHandle,
} = createParts(floatingWindow, {
  root: 'section',
  title: 'div',
  handle: 'div',
})

/** 大きさを変える取っ手。上下左右の辺と 4 つの角。キーボードでは右下の角だけをたどる。 */
const resizeHandles = [
  ['n', '上端'],
  ['e', '右端'],
  ['s', '下端'],
  ['w', '左端'],
  ['ne', '右上の角'],
  ['nw', '左上の角'],
  ['se', '右下の角'],
  ['sw', '左下の角'],
] as const

const handleClass: Record<(typeof resizeHandles)[number][0], string> = {
  n: 'inset-x-3 -top-1 h-2',
  e: 'inset-y-3 -right-1 w-2',
  s: 'inset-x-3 -bottom-1 h-2',
  w: 'inset-y-3 -left-1 w-2',
  ne: '-top-1 -right-1 size-4',
  nw: '-top-1 -left-1 size-4',
  se: '-right-1 -bottom-1 size-4',
  sw: '-bottom-1 -left-1 size-4',
}

/**
 * 見出しをつかんで動かし、端と角で大きさを変えられるウィンドウ。背後の画面も操作できる。
 * `position: relative` などの、置ける範囲になる要素の中に置く。
 * @param props.label - 支援技術へ伝えるウィンドウの名前
 * @param props.area - 置ける範囲の大きさ（px）
 */
export function FloatingWindow({
  title,
  label,
  box,
  area,
  minimum,
  onBoxChange,
  onClose,
  className,
  children,
}: WindowOptions & {
  title: ReactNode
  label: string
  onClose: () => void
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)

  // 開いたらウィンドウへ、閉じたら元の場所へフォーカスを移す
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const previous = element.ownerDocument.activeElement
    const input = element.querySelector<HTMLElement>('textarea:not(:disabled, [aria-hidden])')
    ;(input ?? element).focus({ preventScroll: true })
    return () => {
      if (element.contains(element.ownerDocument.activeElement) && previous instanceof HTMLElement)
        previous.focus({ preventScroll: true })
    }
  }, [])

  return (
    <WindowRoot
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      box={fitWindowBox(box, area, minimum)}
      onBoxChange={onBoxChange}
      area={area}
      minimum={minimum}
      className={cn(
        'border-primary bg-popover text-popover-foreground ring-foreground/10 shadow-primary/30 hover:shadow-primary/50 pointer-events-auto flex flex-col gap-4 rounded-xl border p-4 text-xs/relaxed shadow-lg ring-1 outline-none',
        className,
      )}
    >
      <div className="flex shrink-0 items-center gap-1">
        <WindowTitle
          tabIndex={0}
          role="group"
          aria-label={`${label}のウィンドウを移動`}
          className="font-heading focus-visible:ring-ring/30 flex flex-1 items-center gap-1 rounded-md text-lg font-semibold outline-none select-none focus-visible:ring-2"
        >
          {title}
        </WindowTitle>
        <Button
          variant="ghost"
          size="sm"
          className="hover:text-destructive"
          aria-label="閉じる"
          onClick={onClose}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
      {children}
      {resizeHandles.map(([value, name]) => (
        <WindowHandle
          key={value}
          value={value}
          render={<button type="button" />}
          tabIndex={value === 'se' ? 0 : -1}
          aria-label={`${name}からウィンドウのサイズを変更`}
          className={cn(
            'focus-visible:ring-ring/30 absolute rounded-md outline-none focus-visible:ring-2',
            handleClass[value],
          )}
        />
      ))}
    </WindowRoot>
  )
}
