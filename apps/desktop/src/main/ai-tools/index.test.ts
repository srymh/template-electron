import { describe, expect, it, vi } from 'vitest'

import { aiToolGroups } from '@repo/ai-tools'

import { getAppToolModules } from './index'
import type { AppToolServices } from './index'

vi.mock('electron', () => ({ nativeTheme: { themeSource: 'system' } }))

const services = { getTodoService: vi.fn<AppToolServices['getTodoService']>() }

describe('getAppToolModules', () => {
  it('@repo/ai-tools のまとまりをすべて同じ順で載せる', () => {
    // Arrange
    const expected = aiToolGroups.map((group) => group.id)

    // Act
    const ids = getAppToolModules(services).map((module) => module.group.id)

    // Assert
    expect(ids).toEqual(expected)
  })

  it.each(getAppToolModules(services).map((module) => [module.group.id, module] as const))(
    '%s の実装は、共有の定義と同じ名前・同じ承認設定で、main で実行する',
    (_id, module) => {
      // Arrange
      const expected = module.group.definitions.map((tool) => ({
        name: tool.name,
        needsApproval: tool.needsApproval ?? false,
        executesOnServer: true,
      }))

      // Act
      const actual = module.create().map((tool) => ({
        name: tool.name,
        needsApproval: tool.needsApproval ?? false,
        executesOnServer: tool.execute !== undefined,
      }))

      // Assert
      expect(actual).toEqual(expected)
    },
  )
})
