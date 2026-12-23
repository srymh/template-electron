import { afterEach, describe, expect, it, vi } from 'vitest'
import { toolDefinition } from '@tanstack/ai'
import { z } from 'zod'

import type { AppToolModule } from '../ai-chat/tools'
import { rejectRequest, startMcpHttpServer } from './http-server'
import type { McpHttpServer } from './http-server'
import { createAppMcpServer } from './tools'
import type { McpApprover } from './tools'

const TOKEN = 'x'.repeat(43)

const echoDef = toolDefinition({
  name: 'echoNote',
  description: 'Echo the text',
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ echoed: z.string() }),
})
const writeDef = toolDefinition({
  name: 'writeNote',
  description: 'Write the text',
  inputSchema: z.object({ text: z.string() }),
  outputSchema: z.object({ written: z.string() }),
  needsApproval: true,
})

/** 読むツールと書くツールを 1 つずつ持つまとまり。 */
const modules = (written: string[]): AppToolModule[] => [
  {
    group: { id: 'sample', definitions: [echoDef, writeDef], guide: '`echoNote`: 確認用' },
    create: () => [
      echoDef.server(async ({ text }) => ({ echoed: text })),
      writeDef.server(async ({ text }) => {
        written.push(text)
        return { written: text }
      }),
    ],
  },
]

const servers: McpHttpServer[] = []
afterEach(async () => {
  for (const server of servers.splice(0)) await server.close()
})

async function start(written: string[] = [], approve?: McpApprover) {
  const server = await startMcpHttpServer({
    port: 0,
    token: TOKEN,
    createServer: () => createAppMcpServer(modules(written), { version: 'test', approve }),
    onError: vi.fn(),
  })
  servers.push(server)
  return server
}

/** JSON-RPC の要求を送り、応答（JSON か SSE の data）を読む。 */
async function rpc(url: string, method: string, params: unknown, token = TOKEN) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const text = await response.text()
  const data = response.headers.get('content-type')?.includes('text/event-stream')
    ? text
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim())
        .at(-1)
    : text
  return { status: response.status, body: data ? (JSON.parse(data) as Record<string, any>) : null }
}

describe('rejectRequest', () => {
  const request = (headers: Record<string, string>, path = '/mcp') =>
    new Request(`http://127.0.0.1:39381${path}`, { method: 'POST', headers })

  it('localhost から正しいトークンで /mcp に来た要求だけを通す', () => {
    // Act
    const passed = rejectRequest(
      request({ host: '127.0.0.1:39381', authorization: `Bearer ${TOKEN}` }),
      TOKEN,
    )

    // Assert
    expect(passed).toBeUndefined()
  })

  it.each([
    ['トークンが無い', { host: '127.0.0.1:39381' }, '/mcp', 401],
    ['トークンが違う', { host: '127.0.0.1:39381', authorization: 'Bearer wrong' }, '/mcp', 401],
    [
      'ほかのホスト名（DNS rebinding）',
      { host: 'evil.example:39381', authorization: `Bearer ${TOKEN}` },
      '/mcp',
      403,
    ],
    [
      'ほかのサイトからの Origin',
      { host: '127.0.0.1:39381', origin: 'https://evil.example', authorization: `Bearer ${TOKEN}` },
      '/mcp',
      403,
    ],
    [
      '/mcp 以外の道すじ',
      { host: '127.0.0.1:39381', authorization: `Bearer ${TOKEN}` },
      '/other',
      404,
    ],
  ] as const)('%s要求は断る', (_label, headers, path, status) => {
    // Act
    const rejected = rejectRequest(request(headers, path), TOKEN)

    // Assert
    expect(rejected?.status).toBe(status)
  })
})

describe('rejectRequest のトークンの期限', () => {
  const request = new Request('http://127.0.0.1:39381/mcp', {
    method: 'POST',
    headers: { host: '127.0.0.1:39381', authorization: `Bearer ${TOKEN}` },
  })

  it('期限の前は通し、期限を過ぎたら理由を付けて 401 で断る', async () => {
    // Arrange
    const expiresAt = '2026-12-06T00:00:00.000Z'

    // Act
    const before = rejectRequest(request, TOKEN, expiresAt, Date.parse(expiresAt) - 1)
    const after = rejectRequest(request, TOKEN, expiresAt, Date.parse(expiresAt))

    // Assert
    expect(before).toBeUndefined()
    expect(after?.status).toBe(401)
    const body = (await after!.json()) as { error: { message: string } }
    expect(body.error.message).toContain('期限が切れました')
  })
})

describe('startMcpHttpServer', () => {
  it('127.0.0.1 の /mcp で待ち受け、承認なしでは読むツールだけを出す', async () => {
    // Arrange
    const server = await start()

    // Act
    const { status, body } = await rpc(server.url, 'tools/list', {})

    // Assert
    expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/u)
    expect(status).toBe(200)
    expect(body?.result.tools.map((tool: { name: string }) => tool.name)).toEqual(['echoNote'])
    expect(body?.result.tools[0].annotations).toMatchObject({ readOnlyHint: true })
  })

  it('ツールを呼ぶと、結果を構造化した値と本文で返す', async () => {
    // Arrange
    const server = await start()

    // Act
    const { body } = await rpc(server.url, 'tools/call', {
      name: 'echoNote',
      arguments: { text: 'こんにちは' },
    })

    // Assert
    expect(body?.result.structuredContent).toEqual({ echoed: 'こんにちは' })
    expect(JSON.parse(body?.result.content[0].text)).toEqual({ echoed: 'こんにちは' })
  })

  it('トークンが違えば、ツールを呼ばせない', async () => {
    // Arrange
    const server = await start()

    // Act
    const { status } = await rpc(server.url, 'tools/list', {}, 'wrong')

    // Assert
    expect(status).toBe(401)
  })

  it('承認を求められるときは、書き込むツールも出し、承認されたときだけ実行する', async () => {
    // Arrange
    const written: string[] = []
    const approve = vi
      .fn<McpApprover>()
      .mockResolvedValueOnce('approved')
      .mockResolvedValueOnce('rejected')
    const server = await start(written, approve)

    // Act
    const list = await rpc(server.url, 'tools/list', {})
    const approved = await rpc(server.url, 'tools/call', {
      name: 'writeNote',
      arguments: { text: '承認した' },
    })
    const denied = await rpc(server.url, 'tools/call', {
      name: 'writeNote',
      arguments: { text: '断った' },
    })

    // Assert
    const tools = list.body?.result.tools as { name: string; annotations: object }[]
    expect(tools.map((tool) => tool.name)).toEqual(['echoNote', 'writeNote'])
    expect(tools[1]!.annotations).toMatchObject({ readOnlyHint: false })
    expect(approve).toHaveBeenCalledWith({
      toolName: 'writeNote',
      description: 'Write the text',
      args: { text: '承認した' },
    })
    expect(approved.body?.result.structuredContent).toEqual({ written: '承認した' })
    expect(denied.body?.result.isError).toBe(true)
    expect(written).toEqual(['承認した'])
  })

  it('時間切れなどで実行しなかったときは、理由を返す', async () => {
    // Arrange
    const written: string[] = []
    const server = await start(written, async () => 'timeout')

    // Act
    const result = await rpc(server.url, 'tools/call', {
      name: 'writeNote',
      arguments: { text: 'a' },
    })

    // Assert
    expect(result.body?.result.isError).toBe(true)
    expect(result.body?.result.content[0].text).toContain('時間が過ぎた')
    expect(written).toEqual([])
  })

  it('結果に日付が入っていても、JSON にした文字列で返し、出力のスキーマと合う', async () => {
    // Arrange
    const dateDef = toolDefinition({
      name: 'whenCreated',
      description: 'Return the created date',
      inputSchema: z.object({}),
      outputSchema: z.object({ created: z.string() }),
    })
    const server = await startMcpHttpServer({
      port: 0,
      token: TOKEN,
      createServer: () =>
        createAppMcpServer(
          [
            {
              group: { id: 'dates', definitions: [dateDef] },
              create: () => [
                // 型の上では文字列でも、実際には Date が来ることがある（YAML の日時など）
                dateDef.server(async () => ({
                  created: new Date('2026-12-01T01:00:00.000Z') as unknown as string,
                })),
              ],
            },
          ],
          { version: 'test' },
        ),
      onError: vi.fn(),
    })
    servers.push(server)

    // Act
    const { body } = await rpc(server.url, 'tools/call', { name: 'whenCreated', arguments: {} })

    // Assert
    expect(body?.result.isError).toBeFalsy()
    expect(body?.result.structuredContent).toEqual({ created: '2026-12-01T01:00:00.000Z' })
  })
})
