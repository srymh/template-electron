import { describe, expect, it, vi } from 'vitest'

import { aiToolGroups, approvalToolDefinitions } from '@repo/ai-tools'
import { webSearchToolDef } from '@repo/ai/ollama/tools/definitions'
import type { TodoService } from '@repo/todo'

import { createAiChatTools, getAppToolModules } from './index'

vi.mock('electron', () => ({ nativeTheme: { themeSource: 'system' } }))

// 構成だけを確かめるので、能力は呼ばれない空の値でよい。
const services = { getTodoService: async () => ({}) as TodoService }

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

describe('createAiChatTools', () => {
  it('承認が要るツールは、renderer が承認の表示に使う定義の一覧にすべてある', () => {
    // Arrange
    const rendererApprovalNames = [
      webSearchToolDef.name,
      ...approvalToolDefinitions.map((tool) => tool.name),
    ]

    // Act
    const approvalNames = createAiChatTools(
      { getOllamaApiKey: async () => undefined, services },
      'gpt-oss:20b',
    )
      .filter((tool) => tool.needsApproval === true)
      .map((tool) => tool.name)

    // Assert
    expect(rendererApprovalNames).toEqual(expect.arrayContaining(approvalNames))
  })
})
