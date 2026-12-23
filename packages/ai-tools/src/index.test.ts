import { describe, expect, it } from 'vitest'
import { convertSchemaToJsonSchema } from '@tanstack/ai'

import type { AiToolGroup } from './group'
import { aiToolGroups as groups } from './index'

const aiToolGroups: readonly AiToolGroup[] = groups

type DefinitionWithSchema = { readonly name: string; readonly inputSchema?: unknown }

const allDefinitions = groups.flatMap((group): readonly DefinitionWithSchema[] => group.definitions)

describe('aiToolGroups', () => {
  it('ツール名がまとまりをまたいで重複しない', () => {
    // Arrange
    const names = aiToolGroups.flatMap((group) => group.definitions.map((tool) => tool.name))

    // Act
    const unique = new Set(names)

    // Assert
    expect(unique.size).toBe(names.length)
  })

  it.each(allDefinitions.map((tool) => [tool.name, tool] as const))(
    '%s の入力はモデルへ渡す JSON Schema にできる',
    (_name, tool) => {
      // Arrange
      const inputSchema = tool.inputSchema as Parameters<typeof convertSchemaToJsonSchema>[0]

      // Act
      const jsonSchema = convertSchemaToJsonSchema(inputSchema)

      // Assert
      expect(inputSchema === undefined || jsonSchema?.type === 'object').toBe(true)
    },
  )

  it('使い方の説明で名前を挙げたツールは、そのまとまりに定義がある', () => {
    for (const group of aiToolGroups) {
      // Arrange
      const definedNames = group.definitions.map((tool) => tool.name)

      // Act
      const mentioned = [...(group.guide ?? '').matchAll(/`([^`]+)`/g)].map((match) => match[1])

      // Assert
      expect(definedNames).toEqual(expect.arrayContaining(mentioned))
    }
  })
})
