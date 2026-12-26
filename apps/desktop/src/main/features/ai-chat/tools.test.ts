import { describe, expect, it, vi } from 'vitest'

import { approvalToolDefinitions } from '@repo/ai-tools'
import { webSearchToolDef } from '@repo/ai/ollama/tools/definitions'

import { createAiChatTools } from './tools'

vi.mock('electron', () => ({ nativeTheme: { themeSource: 'system' } }))

describe('createAiChatTools', () => {
  it('承認が要るツールは、renderer が承認の表示に使う定義の一覧にすべてある', () => {
    // Arrange
    const rendererApprovalNames = [
      webSearchToolDef.name,
      ...approvalToolDefinitions.map((tool) => tool.name),
    ]

    // Act
    const approvalNames = createAiChatTools(
      { getOllamaApiKey: async () => undefined, services: { getTodoService: vi.fn() } },
      'gpt-oss:20b',
    )
      .filter((tool) => tool.needsApproval === true)
      .map((tool) => tool.name)

    // Assert
    expect(rendererApprovalNames).toEqual(expect.arrayContaining(approvalNames))
  })
})
