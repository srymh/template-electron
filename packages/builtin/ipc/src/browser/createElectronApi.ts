import { ipcRenderer } from 'electron'

import { createResponseChannel } from '../shared/createResponseChannel'
import type { Api, RecursiveMethodKeys, ExtractMethod, Listener } from '../shared/types'
import type { CreateFn, CreateRendererOnlyFn } from './types'

const useChannelAsInvoke = <TElectronApi extends Api>(
  channel: RecursiveMethodKeys<TElectronApi>,
) => {
  const invoke = (...args: any[]) => ipcRenderer.invoke(channel, ...args)
  return invoke as ExtractMethod<TElectronApi, typeof channel>
}

/**
 * 1 つの event チャンネルの受け取り。main への登録は 1 つにし、画面の中の受け取り手すべてに配る。
 */
export type EventSubscription = {
  listeners: Set<Listener<any>>
  /** main への登録をやめ、受け取り手をすべて外す */
  dispose: () => void
}

const useChannelAsEvent =
  (map: Map<string, EventSubscription>) =>
  <TElectronApi extends Api>(channel: RecursiveMethodKeys<TElectronApi>) => {
    const responseChannel = createResponseChannel(channel)

    /** main へ登録し、受け取ったものを受け取り手すべてに配る。 */
    const subscribe = (): EventSubscription => {
      const listeners = new Set<Listener<any>>()
      // イベント取りこぼしを防ぐため、先にリスナーを登録する
      const listenerWrapper = (_: Electron.IpcRendererEvent, ...args: any[]) => {
        // 規約として args[1] 以降は無視して、args[0] のみを渡す
        for (const listener of listeners) listener(args[0])
      }
      ipcRenderer.on(responseChannel, listenerWrapper)

      let disposed = false
      const subscription: EventSubscription = {
        listeners,
        dispose: () => {
          if (disposed) return
          disposed = true
          listeners.clear()
          if (map.get(channel) === subscription) map.delete(channel)

          // main プロセスにメッセージを送信してリスナーを解除します
          ipcRenderer.off(responseChannel, listenerWrapper)
          ipcRenderer
            .invoke(channel, false)
            .then((success) => {
              if (!success) {
                console.warn(`Listener for ${channel} was already removed in main process.`)
              }
            })
            .catch((error) => console.error(`Failed to remove listener for ${channel}:`, error))
        },
      }

      // main プロセスにメッセージを送信してリスナーを登録します
      ipcRenderer
        .invoke(channel, true)
        .then((success) => {
          if (!success) {
            console.warn(`Listener for ${channel} was already registered in main process.`)
          }
        })
        .catch((error) => {
          console.error(`Failed to register listener for ${channel}:`, error)
          // main 登録に失敗した場合はロールバックして後始末する
          subscription.dispose()
        })
      return subscription
    }

    /**
     * 受け取り手を足す。同じチャンネルを画面の複数の場所で受け取れる（main への登録は 1 つ）。
     * @returns この受け取り手を外す関数。受け取り手が居なくなったら main への登録もやめる
     */
    const addListener = (listener: Listener<any>) => {
      let subscription = map.get(channel)
      if (!subscription) {
        subscription = subscribe()
        map.set(channel, subscription)
      }

      const current = subscription
      current.listeners.add(listener)

      // 二重実行防止用フラグ
      let removed = false
      return () => {
        if (removed) return
        removed = true
        current.listeners.delete(listener)
        if (current.listeners.size === 0) current.dispose()
      }
    }

    return addListener as ExtractMethod<TElectronApi, typeof channel>
  }

/**
 * Electron API オブジェクトを生成します。
 *
 * 使用できるプロセス
 * - renderer process: OK
 * - main process: NG
 *
 * @param create Electron API 作成関数
 * @param options オプション
 * @returns 不変の Electron API オブジェクト
 */
export const createElectronApi = <TElectronApi extends Api>(
  createFn: CreateFn<TElectronApi>,
  options: {
    registeredEventMap: Map<string, EventSubscription>
  },
): Readonly<TElectronApi> => {
  const { registeredEventMap } = options ?? {}

  const electronApi = createFn({
    defineHelper: <T extends TElectronApi>(api: T) => api,
    useChannelAsInvoke: useChannelAsInvoke<TElectronApi>,
    useChannelAsEvent: useChannelAsEvent(registeredEventMap)<TElectronApi>,
  })

  // 不変オブジェクトとして返す
  return Object.freeze(electronApi)
}

export const createRendererOnlyElectronApi = <TElectronApi extends Api>(
  createFn: CreateRendererOnlyFn<TElectronApi>,
): Readonly<TElectronApi> => {
  const electronApi = createFn({ defineHelper: <T extends TElectronApi>(api: T) => api })

  // 不変オブジェクトとして返す
  return Object.freeze(electronApi)
}
