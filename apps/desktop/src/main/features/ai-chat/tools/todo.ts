import {
  createTodoToolDef,
  listTodosToolDef,
  setTodoCompletedToolDef,
  updateTodoToolDef,
} from '@repo/ai-tools'
import type { TodoItem, TodoService } from '@repo/todo'

const toResult = (todo: TodoItem) => ({
  id: todo.id,
  title: todo.title,
  description: todo.description ?? null,
  completed: todo.completed,
  updatedAt: todo.updatedAt,
})

/** 未完了を先に、新しく更新した順に並べる。 */
const compareTodos = (a: TodoItem, b: TodoItem) =>
  Number(a.completed) - Number(b.completed) || b.updatedAt.localeCompare(a.updatedAt)

/** 段落が分かれるように、空行を挟んで追記する。 */
const appendText = (description: string | undefined, text: string) => {
  const current = description ?? ''
  const separator =
    current === '' || current.endsWith('\n\n') ? '' : current.endsWith('\n') ? '\n' : '\n\n'
  return `${current}${separator}${text}`
}

/**
 * ToDo を読み書きするツールの実装。定義と承認の要否は `@repo/ai-tools` の `todoToolGroup`。
 * @param getService - ToDo の service（書き込みを画面へ知らせるもの）
 * @returns チャットのツール
 */
export function createTodoTools(getService: () => Promise<TodoService>) {
  const listTodos = listTodosToolDef.server(async ({ status = 'open', query, limit = 30 }) => {
    const terms = (query ?? '').toLowerCase().split(/\s+/u).filter(Boolean)
    const todos = (await (await getService()).list())
      .filter((todo) => status === 'all' || todo.completed === (status === 'completed'))
      .filter((todo) => {
        const text = `${todo.title}\n${todo.description ?? ''}`.toLowerCase()
        return terms.every((term) => text.includes(term))
      })
      .sort(compareTodos)
    return { todos: todos.slice(0, limit).map(toResult), total: todos.length }
  })

  const createTodo = createTodoToolDef.server(async (input) => {
    const todo = await (await getService()).create(input)
    return { id: todo.id, message: `ToDo「${todo.title}」を作りました。` }
  })

  const updateTodo = updateTodoToolDef.server(async ({ id, title, appendToDescription }) => {
    const service = await getService()
    const current = await service.get(id)
    if (!current) throw new Error(`ToDo が見つかりません: ${id}`)
    const todo = await service.update(id, {
      ...(title === undefined ? {} : { title }),
      ...(appendToDescription === undefined
        ? {}
        : { description: appendText(current.description, appendToDescription) }),
    })
    return { id: todo.id, message: `ToDo「${todo.title}」を更新しました。` }
  })

  const setTodoCompleted = setTodoCompletedToolDef.server(async ({ id, completed }) => {
    const todo = await (await getService()).setCompleted(id, completed)
    return {
      id: todo.id,
      message: completed
        ? `ToDo「${todo.title}」を完了にしました。`
        : `ToDo「${todo.title}」を未完了に戻しました。`,
    }
  })

  return [listTodos, createTodo, updateTodo, setTodoCompleted]
}
