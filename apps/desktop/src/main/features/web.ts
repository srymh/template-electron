import type { WebContext } from '@your-app-name/api/web'

import type { DesktopFeatureFactory } from '../app/feature'

/**
 * 対象windowのWebContentsと全画面の状態を渡す機能を作成する。
 * @returns windowごとにWebContentsと全画面の状態の取得窓口を生成する機能
 */
export const createWebFeature: DesktopFeatureFactory<WebContext> = () => ({
  createWindowContext: ({ win }) => ({
    getWebContents: () => win.webContents,
    isFullScreen: () => win.isFullScreen(),
    onFullScreenChanged: (listener) => {
      const onEnter = () => listener(true)
      const onLeave = () => listener(false)
      win.on('enter-full-screen', onEnter)
      win.on('leave-full-screen', onLeave)
      return () => {
        win.off('enter-full-screen', onEnter)
        win.off('leave-full-screen', onLeave)
      }
    },
  }),
})
