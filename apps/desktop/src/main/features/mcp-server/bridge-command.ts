import path from 'node:path'

import type { McpBridgeCommand } from '@your-app-name/api/mcp-server'

/** 中継のスクリプトの名前。preload と同じ場所に出す（`vite.config.ts`）。 */
export const MCP_BRIDGE_FILE_NAME = 'mcp-bridge.cjs'

/** アプリの実行ファイルを Node として動かす環境変数。 */
const RUN_AS_NODE = 'ELECTRON_RUN_AS_NODE'

/**
 * stdio だけに対応するクライアント（Claude Desktop・ChatGPT デスクトップなど）が起動する中継の起動方法を作る。
 * I/O は行わない。アプリの実行ファイルを Node として動かす（`ELECTRON_RUN_AS_NODE=1`）ので、別に Node を入れなくてよい。
 *
 * クライアントによっては、設定の `env` に書いた `ELECTRON_RUN_AS_NODE` を渡さない（ChatGPT デスクトップで確認）。
 * 渡らないとアプリそのものが起動してしまうので、macOS・Linux では `/usr/bin/env` で起動のコマンドに含める。
 * Windows には `/usr/bin/env` が無いので、`env` だけに頼る。
 * @param options.execPath - アプリ（Electron）の実行ファイル
 * @param options.preloadPath - preload スクリプトのパス。中継は同じフォルダーにある
 * @param options.settingsPath - MCP サーバーの設定ファイル。中継が接続先とトークンを読む
 * @param options.platform - OS（`process.platform`）
 */
export function resolveBridgeCommand({
  execPath,
  preloadPath,
  settingsPath,
  platform = process.platform,
}: {
  execPath: string
  preloadPath: string
  settingsPath: string
  platform?: NodeJS.Platform
}): McpBridgeCommand {
  // パッケージしたアプリでは、中継を asar の外（app.asar.unpacked）に出している
  const bridgePath = path
    .join(path.dirname(preloadPath), MCP_BRIDGE_FILE_NAME)
    .replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`)
  const args = [bridgePath, '--config', settingsPath]
  const env = { [RUN_AS_NODE]: '1' }
  if (platform === 'win32') return { command: execPath, args, env }
  return { command: '/usr/bin/env', args: [`${RUN_AS_NODE}=1`, execPath, ...args], env }
}
