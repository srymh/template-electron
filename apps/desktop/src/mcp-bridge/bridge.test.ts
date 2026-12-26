import { afterEach, describe, expect, it, vi } from 'vitest'
import { toolDefinition } from '@tanstack/ai'
import { z } from 'zod'

import { startMcpHttpServer } from '../main/features/mcp-server/http-server'
import type { McpHttpServer } from '../main/features/mcp-server/http-server'
import { createAppMcpServer } from '../main/features/mcp-server/tools'
import { UNAVAILABLE_MESSAGE, createBridge, parseSse } from './bridge'

const TOKEN = 'z'.repeat(43)

const echoDef = toolDefinition({
  name: 'echoNote',
  description: 'Echo the text',
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ echoed: z.string() }),
})

const servers: McpHttpServer[] = []
afterEach(async () => {
  for (const server of servers.splice(0)) await server.close()
})

/** アプリの MCP サーバーを空いているポートで起動する。 */
async function startServer() {
  const server = await startMcpHttpServer({
    port: 0,
    token: TOKEN,
    createServer: () =>
      createAppMcpServer(
        [
          {
            group: { id: 'sample', definitions: [echoDef] },
            create: () => [echoDef.server(async ({ text }) => ({ echoed: text }))],
          },
        ],
        { version: 'test' },
      ),
    onError: vi.fn(),
  })
  servers.push(server)
  return { server, port: Number(new URL(server.url).port) }
}

const line = (id: number | undefined, method: string, params: unknown = {}) =>
  JSON.stringify({ jsonrpc: '2.0', ...(id === undefined ? {} : { id }), method, params })

function setup(config: { enabled: boolean; port: number; token: string } | null) {
  const written: Record<string, any>[] = []
  const bridge = createBridge({
    readConfig: async () => config,
    fetch: globalThis.fetch,
    write: (message) => written.push(message as Record<string, any>),
  })
  return { bridge, written }
}

describe('MCP の stdio の中継', () => {
  it('初期化からツールの呼び出しまで、アプリの MCP サーバーへ中継する', async () => {
    // Arrange
    const { port } = await startServer()
    const { bridge, written } = setup({ enabled: true, port, token: TOKEN })

    // Act
    await bridge.handle(
      line(1, 'initialize', {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'test', version: '1' },
      }),
    )
    await bridge.handle(line(undefined, 'notifications/initialized'))
    await bridge.handle(line(2, 'tools/list'))
    await bridge.handle(line(3, 'tools/call', { name: 'echoNote', arguments: { text: 'やあ' } }))

    // Assert
    expect(written.map((message) => message.id)).toEqual([1, 2, 3])
    expect(written[0]!.result.serverInfo.name).toBe('your-app-name')
    expect(written[1]!.result.tools.map((tool: { name: string }) => tool.name)).toEqual([
      'echoNote',
    ])
    expect(written[2]!.result.structuredContent).toEqual({ echoed: 'やあ' })
  })

  it('アプリが動いていない・OFF なら、要求には理由を返し、通知には何も返さない', async () => {
    // Arrange
    const off = setup({ enabled: false, port: 39_999, token: TOKEN })
    const missing = setup(null)

    // Act
    await off.bridge.handle(line(1, 'tools/list'))
    await off.bridge.handle(line(undefined, 'notifications/initialized'))
    await missing.bridge.handle(line(2, 'tools/list'))

    // Assert
    expect(off.written).toEqual([
      { jsonrpc: '2.0', id: 1, error: { code: -32_000, message: UNAVAILABLE_MESSAGE } },
    ])
    expect(missing.written[0]!.error.message).toBe(UNAVAILABLE_MESSAGE)
  })

  it('トークンが合わなければ、要求への失敗として返す', async () => {
    // Arrange
    const { port } = await startServer()
    const { bridge, written } = setup({ enabled: true, port, token: 'wrong' })

    // Act
    await bridge.handle(line(1, 'tools/list'))

    // Assert
    expect(written).toEqual([
      expect.objectContaining({ id: 1, error: expect.objectContaining({ code: -32_000 }) }),
    ])
    expect(written[0]!.error.message).toContain('トークンが違います')
  })

  it('応答本文の受信中に切断されたら要求の ID で失敗を返し、通知には返さない', async () => {
    const write = vi.fn()
    const bridge = createBridge({
      readConfig: async () => ({ enabled: true, port: 39_999, token: TOKEN }),
      fetch: async () =>
        new Response(
          new ReadableStream({ start: (stream) => stream.error(new Error('terminated')) }),
        ),
      write,
    })

    await bridge.handle(line(42, 'tools/call'))
    await bridge.handle(line(undefined, 'notifications/initialized'))

    expect(write).toHaveBeenCalledExactlyOnceWith({
      jsonrpc: '2.0',
      id: 42,
      error: { code: -32_000, message: expect.stringContaining('切断') },
    })
  })

  it('読めない行には Parse error を返す', async () => {
    // Arrange
    const { bridge, written } = setup(null)

    // Act
    await bridge.handle('{ broken')

    // Assert
    expect(written[0]!.error.code).toBe(-32_700)
  })
})

describe('parseSse', () => {
  it('data の行をつないで、イベントごとに JSON-RPC にする', () => {
    // Act
    const messages = parseSse(
      'event: message\ndata: {"jsonrpc":"2.0",\ndata: "id":1}\n\n: ping\n\ndata: {"jsonrpc":"2.0","id":2}\n\n',
    )

    // Assert
    expect(messages).toEqual([
      { jsonrpc: '2.0', id: 1 },
      { jsonrpc: '2.0', id: 2 },
    ])
  })
})
