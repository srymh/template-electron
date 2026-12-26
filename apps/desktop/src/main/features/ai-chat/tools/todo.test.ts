import { DatabaseSync } from 'node:sqlite'

import { beforeEach, describe, expect, it } from 'vitest'

import { createTodoMemoryStorage, createTodoService, createTodoSqliteStorage } from '@repo/todo'
import type { TodoService } from '@repo/todo'

import { createTodoTools } from './todo'

let service: TodoService
let ids: Record<'report' | 'shopping' | 'done', string>

beforeEach(async () => {
  let tick = 0
  service = createTodoService({
    storage: createTodoMemoryStorage(),
    // 作った順に更新日時が進むようにする
    now: () => new Date(Date.UTC(2026, 11, 1, 0, 0, tick++)).toISOString(),
  })
  const report = await service.create({ title: '報告書を書く', description: '第 2 四半期の分' })
  const shopping = await service.create({ title: '牛乳を買う' })
  const done = await service.create({ title: '請求書を送る' })
  await service.setCompleted(done.id, true)
  ids = { report: report.id, shopping: shopping.id, done: done.id }
})

/** ツールを名前で取り出して実行する。 */
async function run(name: string, args: unknown) {
  const tool = createTodoTools(async () => service).find((t) => t.name === name)
  if (!tool?.execute) throw new Error(`ツールがありません: ${name}`)
  return (tool.execute as (input: unknown) => Promise<unknown>)(args)
}

type ListResult = { todos: { id: string; title: string }[]; total: number }

describe('ToDo のツール', () => {
  it('既定では未完了だけを、新しく更新した順に返す', async () => {
    // Act
    const result = (await run('listTodos', {})) as ListResult

    // Assert
    expect(result.todos.map((t) => t.id)).toEqual([ids.shopping, ids.report])
    expect(result.total).toBe(2)
  })

  it('状態・語・件数で絞れる', async () => {
    // Act
    const completed = (await run('listTodos', { status: 'completed' })) as ListResult
    const query = (await run('listTodos', { query: '報告書 四半期' })) as ListResult
    const limited = (await run('listTodos', { status: 'all', limit: 1 })) as ListResult

    // Assert
    expect(completed.todos.map((t) => t.id)).toEqual([ids.done])
    expect(query.todos.map((t) => t.id)).toEqual([ids.report])
    expect([limited.todos.length, limited.total]).toEqual([1, 3])
  })

  it('ToDo を作る', async () => {
    // Act
    const result = (await run('createTodo', { title: '資料を印刷する' })) as { id: string }

    // Assert
    expect(await service.get(result.id)).toMatchObject({
      title: '資料を印刷する',
      completed: false,
    })
  })

  it('指定した項目だけを変え、説明は末尾に追記する（既存の説明は残す）', async () => {
    // Act
    await run('updateTodo', { id: ids.report, appendToDescription: '- 図を足す' })
    await run('updateTodo', { id: ids.shopping, title: '豆乳を買う' })

    // Assert
    expect(await service.get(ids.report)).toMatchObject({
      title: '報告書を書く',
      description: '第 2 四半期の分\n\n- 図を足す',
    })
    expect((await service.get(ids.shopping))?.title).toBe('豆乳を買う')
  })

  it('別々のツールから同じ ToDo に同時に追記しても、両方を順に保存する', async () => {
    const db = new DatabaseSync(':memory:')
    try {
      service = createTodoService({ storage: await createTodoSqliteStorage(db) })
      const { id } = await service.create({ title: '報告書', description: '初稿' })
      await Promise.all([
        run('updateTodo', { id, appendToDescription: '図を追加' }),
        run('updateTodo', { id, appendToDescription: '出典を追加' }),
      ])

      expect((await service.get(id))?.description).toBe('初稿\n\n図を追加\n\n出典を追加')
    } finally {
      db.close()
    }
  })

  it('完了にし、未完了に戻す', async () => {
    // Act
    await run('setTodoCompleted', { id: ids.shopping, completed: true })
    const completed = (await service.get(ids.shopping))?.completed
    await run('setTodoCompleted', { id: ids.shopping, completed: false })

    // Assert
    expect(completed).toBe(true)
    expect((await service.get(ids.shopping))?.completed).toBe(false)
  })

  it('無い ToDo を変えようとしたら失敗する', async () => {
    // Act
    const update = run('updateTodo', { id: 'missing', title: '新しい題' })

    // Assert
    await expect(update).rejects.toThrow('ToDo が見つかりません')
  })
})
