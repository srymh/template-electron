import { z } from 'zod'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/** ウィンドウの位置と大きさ。置ける範囲の幅・高さに対する割合（0〜1）で持つ。 */
export type RelativeBox = { x: number; y: number; width: number; height: number }

const ratio = z.number().min(0).max(1)
const LayoutSchema = z.object({
  box: z.object({ x: ratio, y: ratio, width: ratio.positive(), height: ratio.positive() }),
})

type ChatWindowLayoutState = {
  /** 最後に置いた位置と大きさ。`null` なら初めの配置で開く */
  box: RelativeBox | null
  setBox: (box: RelativeBox) => void
}

/** AI チャットのウィンドウの位置と大きさ。端末の画面に依存するので `localStorage` に保存する。 */
export const useChatWindowLayout = create<ChatWindowLayoutState>()(
  persist(
    (set) => ({
      box: null,
      setBox: (box) => set({ box }),
    }),
    {
      name: 'your-app-name.chat-window',
      storage: createJSONStorage(() => localStorage),
      partialize: ({ box }) => ({ box }),
      // 壊れた値は読まず、初めの配置で開く
      merge: (persisted, current) => {
        const parsed = LayoutSchema.safeParse(persisted)
        return parsed.success ? { ...current, box: parsed.data.box } : current
      },
    },
  ),
)
