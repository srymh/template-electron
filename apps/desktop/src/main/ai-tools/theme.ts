import { nativeTheme } from 'electron'

import { switchThemeDarkToolDef, switchThemeLightToolDef } from '@repo/ai-tools'

/**
 * アプリのテーマを切り替えるツールの実装。定義は `@repo/ai-tools` の `themeToolGroup`。
 * @returns テーマ切り替えツール
 */
export function createThemeTools() {
  const switchThemeDark = switchThemeDarkToolDef.server(async () => {
    nativeTheme.themeSource = 'dark'
    return { content: [{ type: 'text', text: 'テーマを「dark」に変更しました。' }] }
  })

  const switchThemeLight = switchThemeLightToolDef.server(async () => {
    nativeTheme.themeSource = 'light'
    return { content: [{ type: 'text', text: 'テーマを「light」に変更しました。' }] }
  })

  return [switchThemeDark, switchThemeLight]
}
