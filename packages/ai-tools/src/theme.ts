import { toolDefinition } from '@tanstack/ai'

import type { AiToolGroup } from './group'

export const switchThemeDarkToolDef = toolDefinition({
  name: 'switch_theme_dark',
  description: "Change the application's theme to dark.",
})

export const switchThemeLightToolDef = toolDefinition({
  name: 'switch_theme_light',
  description: "Change the application's theme to light.",
})

/** アプリのテーマを切り替えるツール。 */
export const themeToolGroup = {
  id: 'theme',
  definitions: [switchThemeDarkToolDef, switchThemeLightToolDef],
} as const satisfies AiToolGroup
