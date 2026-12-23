import { useLayoutEffect, useState } from 'react'

import { BotIcon } from 'lucide-react'

import { FloatingWindow } from '@repo/ui-next/components/floating-window'
import type { WindowBox } from '@repo/ui-next/components/floating-window'

import { useChatWindowLayout } from '../stores/chat-window-layout'
import { Chat } from './chat'
import { useChatWindow } from './chat-context'

type Size = { width: number; height: number }

const minimum = { width: 360, height: 360 }

/** 初めの配置。画面の右上に置く。 */
const initialBox = (area: Size): WindowBox => {
  const width = Math.min(448, area.width - 32)
  return { x: area.width - width - 16, y: 8, width, height: Math.min(640, area.height - 24) }
}

/** 移動・サイズ変更ができ、背後の画面も操作できるチャットのウィンドウ。 */
export function ChatWindow({ username }: { username?: string }) {
  const { setOpen } = useChatWindow()
  const saved = useChatWindowLayout((state) => state.box)
  const setBox = useChatWindowLayout((state) => state.setBox)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [area, setArea] = useState<Size | null>(null)

  useLayoutEffect(() => {
    if (!container) return
    const measure = () =>
      setArea({ width: container.clientWidth || 1, height: container.clientHeight || 1 })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [container])

  return (
    // タイトルバーに重ならないよう、その下の範囲に置く
    <div
      ref={setContainer}
      className="pointer-events-none fixed inset-x-0 top-(--header-height) bottom-0 z-50"
    >
      {area && (
        <FloatingWindow
          title={
            <>
              <BotIcon aria-hidden />
              <span>AIチャット</span>
            </>
          }
          label="AIチャット"
          area={area}
          minimum={minimum}
          box={
            saved
              ? {
                  x: saved.x * area.width,
                  y: saved.y * area.height,
                  width: saved.width * area.width,
                  height: saved.height * area.height,
                }
              : initialBox(area)
          }
          onBoxChange={(box) =>
            setBox({
              x: box.x / area.width,
              y: box.y / area.height,
              width: box.width / area.width,
              height: box.height / area.height,
            })
          }
          onClose={() => setOpen(false)}
        >
          <Chat username={username} />
        </FloatingWindow>
      )}
    </div>
  )
}
