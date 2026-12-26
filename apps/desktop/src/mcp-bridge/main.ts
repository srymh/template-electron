/**
 * MCP の stdio の中継の入口。アプリ（Electron）の実行ファイルを `ELECTRON_RUN_AS_NODE=1` で動かして起動する。
 * `--config <path>` にアプリの MCP サーバーの設定ファイル（`electron/mcp-server.json`）を渡す。
 * 標準出力は JSON-RPC だけに使い、ログは標準エラーに書く。
 */
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'

import { createBridge } from './bridge'
import type { BridgeConfig } from './bridge'

const configIndex = process.argv.indexOf('--config')
const configPath = configIndex >= 0 ? process.argv[configIndex + 1] : undefined
if (!configPath) {
  process.stderr.write('使い方: mcp-bridge --config <mcp-server.json のパス>\n')
  process.exit(2)
}

const bridge = createBridge({
  readConfig: async () => {
    try {
      return JSON.parse(await readFile(configPath, 'utf8')) as BridgeConfig
    } catch {
      return null
    }
  },
  fetch: globalThis.fetch,
  write: (message) => process.stdout.write(`${JSON.stringify(message)}\n`),
})

const pending = new Set<Promise<void>>()
const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
  const task = bridge.handle(line).catch((error: unknown) => {
    process.stderr.write(`[mcp-bridge] ${String(error)}\n`)
  })
  pending.add(task)
  void task.finally(() => pending.delete(task))
})
lines.on('close', () => {
  // 送り終えた要求の応答を返してから終わる
  void Promise.allSettled(pending).then(() => process.exit(0))
})
