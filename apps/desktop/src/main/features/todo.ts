import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { createTodoRuntime, createTodoSqliteStorage } from '@repo/todo'
import type { TodoRuntime, TodoService } from '@repo/todo'
import type { TodoContext } from '@your-app-name/api/todo'

import type { AppHost, DesktopFeature } from '../app/feature'
import { createNotifyingGetter } from '../utils/notify-on-write'

type TodoRuntimeInitOptions = {
  dbPath: string
}

type DesktopTodoRuntime = TodoRuntime<TodoRuntimeInitOptions>

/** Todo の機能。AI のツールも使うため、service の取得窓口も公開する。 */
export type TodoFeature = DesktopFeature<TodoContext> & {
  getService: () => Promise<TodoService>
}

/**
 * window間で共有するTodo runtimeを遅延作成する機能を作成する。
 * @param host - 保存先と終了処理の能力
 * @returns windowごとにserviceの取得窓口を生成する機能
 */
export function createTodoFeature({ appRuntime }: AppHost): TodoFeature {
  let sharedRuntime: DesktopTodoRuntime | null = null
  const listeners = new Set<(value: void) => void>()

  const getSharedService: TodoContext['getService'] = async () => {
    let runtime = sharedRuntime
    if (runtime && runtime.isInitialized()) {
      return runtime.getService()
    }

    if (!runtime) {
      const newRuntime = createDesktopTodoRuntime()
      sharedRuntime = newRuntime
      appRuntime.addDispose(() => newRuntime.dispose())
      runtime = newRuntime
    }

    await runtime.init({
      dbPath: path.join(appRuntime.paths.electronDataPath, 'todo.db'),
    })
    return runtime.getService()
  }

  const getService = createNotifyingGetter(
    getSharedService,
    ['create', 'update', 'setCompleted', 'remove'],
    () => {
      for (const listener of listeners) listener()
    },
  )

  return {
    getService,
    createWindowContext: () => ({
      getService,
      onChanged: (listener) => {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    }),
  }
}

function createDesktopTodoRuntime(): DesktopTodoRuntime {
  return createTodoRuntime<TodoRuntimeInitOptions>({
    createStorage: async ({ dbPath }) => {
      const sqliteDb = new DatabaseSync(dbPath, { timeout: 5000 })

      try {
        return {
          value: await createTodoSqliteStorage(sqliteDb),
          dispose: () => {
            sqliteDb.close()
          },
        }
      } catch (error) {
        sqliteDb.close()
        throw error
      }
    },
  })
}
