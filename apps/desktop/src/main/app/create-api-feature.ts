import { app, shell } from 'electron'

import type { Context as ApiContext } from '@your-app-name/api/main'

import { createAiChatFeature } from '../features/ai-chat'
import { getAppToolModules } from '../features/ai-chat/tools'
import type { AiChatToolServices } from '../features/ai-chat/tools'
import { createAuthFeature } from '../features/auth'
import { createFileSystemFeature } from '../features/fs'
import { createMcpServerFeature } from '../features/mcp-server'
import { createSecretFeature } from '../features/secret'
import { createStorageDemoFeature } from '../features/storage-demo'
import { createThemeFeature } from '../features/theme'
import { createTodoFeature } from '../features/todo'
import { createWebFeature } from '../features/web'
import type { DesktopFeatureFactory } from './feature'

/**
 * 全機能を一度ずつ構築し、windowごとのAPI contextへ束ねる。
 * @param host - アプリ単位の実行環境能力
 * @returns 全機能のcontextをwindowごとに生成する機能
 */
export const createApiFeature: DesktopFeatureFactory<ApiContext> = (host) => {
  const fs = createFileSystemFeature(host)
  const theme = createThemeFeature(host)
  const auth = createAuthFeature(host)
  const web = createWebFeature(host)
  const secret = createSecretFeature(host)
  const todo = createTodoFeature(host)
  const toolServices: AiChatToolServices = { getTodoService: todo.getService }
  const aiChat = createAiChatFeature(host, {
    services: toolServices,
    openExternal: (url) => shell.openExternal(url),
  })
  const mcpServer = createMcpServerFeature(host, {
    getModules: () => getAppToolModules(toolServices),
    version: app.getVersion(),
    execPath: process.execPath,
    // 外の AI が書き込みの承認を待っていることを知らせる（macOS の Dock）
    requestAttention: () => app.dock?.bounce('informational'),
  })
  // 設定が ON なら待ち受ける（OFF なら何もしない）
  void mcpServer.start()
  const storageDemo = createStorageDemoFeature(host)

  return {
    createWindowContext: (windowHost) => ({
      fs: fs.createWindowContext(windowHost),
      theme: theme.createWindowContext(windowHost),
      aiChat: aiChat.createWindowContext(windowHost),
      auth: auth.createWindowContext(windowHost),
      web: web.createWindowContext(windowHost),
      secret: secret.createWindowContext(windowHost),
      todo: todo.createWindowContext(windowHost),
      mcpServer: mcpServer.createWindowContext(windowHost),
      storageDemo: storageDemo.createWindowContext(windowHost),
    }),
  }
}
