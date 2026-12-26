import { createStore } from 'zustand/vanilla'

import type { Model } from '@repo/ai/shared'

/** 会話の一覧に並べる情報。会話の中身（メッセージ・下書き）は `ChatSessionSnapshot` が持つ。 */
export type ChatSessionMeta = {
  id: string
  /** 作った時刻（ミリ秒） */
  createdAt: number
  model: Model
}

/**
 * 会話を動かしている部品（`ChatSessionRunner`）が、描画のたびに書き込む会話の状態。
 * 表示する画面は、選んでいる会話のものを読む。
 */
export type ChatSessionSnapshot = {
  id: string
  isEmpty: boolean
  /** 一覧に出す名前。最初に送った文から作る。まだ送っていなければ `null` */
  title: string | null
  isLoading: boolean
}

export type ChatSessionsState<T extends ChatSessionSnapshot = ChatSessionSnapshot> = {
  /** 作った順 */
  sessions: ChatSessionMeta[]
  activeId: string
  /** 新しく作る会話のモデル。最後に選んだモデルを引き継ぐ */
  defaultModel: Model
  snapshots: Partial<Record<string, T>>
  /** 新しい会話を始める。中身のない会話があれば、作らずにそれを開く */
  create: () => void
  select: (id: string) => void
  /** 会話を閉じる（生成中なら止まる）。最後の 1 つを閉じたときは、新しい会話を始める */
  close: (id: string) => void
  /** 開いている会話のモデルを変え、次に作る会話にも使う */
  setModel: (model: Model) => void
  publish: (id: string, snapshot: T) => void
}

const newSession = (model: Model): ChatSessionMeta => ({
  id: crypto.randomUUID(),
  createdAt: Date.now(),
  model,
})

/**
 * 会話の一覧と、開いている会話。会話と承認待ちは保存せず、アプリを閉じると消える。
 * @param defaultModel - 最初の会話のモデル
 */
export function createChatSessionsStore<T extends ChatSessionSnapshot>(defaultModel: Model) {
  const first = newSession(defaultModel)
  return createStore<ChatSessionsState<T>>()((set, get) => ({
    sessions: [first],
    activeId: first.id,
    defaultModel,
    snapshots: {},
    create: () => {
      const { sessions, snapshots, defaultModel: model } = get()
      const empty = sessions.find((session) => snapshots[session.id]?.isEmpty ?? true)
      if (empty) {
        set({ activeId: empty.id })
        return
      }
      const session = newSession(model)
      set({ sessions: [...sessions, session], activeId: session.id })
    },
    select: (id) => {
      if (get().sessions.some((session) => session.id === id)) set({ activeId: id })
    },
    close: (id) => {
      const { sessions, activeId, snapshots, defaultModel: model } = get()
      const index = sessions.findIndex((session) => session.id === id)
      if (index < 0) return
      const rest = sessions.filter((session) => session.id !== id)
      const { [id]: _closed, ...remaining } = snapshots
      if (rest.length === 0) {
        const session = newSession(model)
        set({ sessions: [session], activeId: session.id, snapshots: remaining })
        return
      }
      // 開いていた会話を閉じたら、一覧で隣にあった会話を開く
      const next = activeId === id ? rest[Math.min(index, rest.length - 1)]!.id : activeId
      set({ sessions: rest, activeId: next, snapshots: remaining })
    },
    setModel: (model) => {
      const { sessions, activeId } = get()
      set({
        defaultModel: model,
        sessions: sessions.map((session) =>
          session.id === activeId ? { ...session, model } : session,
        ),
      })
    },
    publish: (id, snapshot) => {
      if (!get().sessions.some((session) => session.id === id)) return
      set((state) => ({ snapshots: { ...state.snapshots, [id]: snapshot } }))
    },
  }))
}

export type ChatSessionsStore<T extends ChatSessionSnapshot = ChatSessionSnapshot> = ReturnType<
  typeof createChatSessionsStore<T>
>
