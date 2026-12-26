import fs from 'node:fs/promises'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { todoToolGroup } from '@repo/ai-tools'
import { createTodoMemoryStorage, createTodoService } from '@repo/todo'
import type { McpServerContext, McpServerStatus } from '@your-app-name/api/mcp-server'

import { createBridge } from '../../../mcp-bridge/bridge'
import type { AppRuntime } from '../../app/app-runtime'
import type { AppToolModule } from '../ai-chat/tools'
import { createTodoTools } from '../ai-chat/tools/todo'
import { createMcpServerFeature } from './index'
import { readMcpSettings, resolveMcpSettingsPath, writeMcpSettings } from './settings'

let dir: string
const disposers: (() => unknown)[] = []

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-server-feature-'))
})

afterEach(async () => {
  for (const dispose of disposers.splice(0).reverse()) await dispose()
  await fs.rm(dir, { recursive: true, force: true })
})

/** 空いているポートを 1 つ選ぶ。 */
async function freePort() {
  const server = http.createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  await new Promise<void>((resolve) => server.close(() => resolve()))
  return port
}

const DAY_MS = 24 * 60 * 60 * 1000

async function setup(
  port?: number,
  token: { issuedAt?: string; lifetimeDays?: number | null; enabled?: boolean } = {},
  options: { modules?: AppToolModule[]; now?: () => number } = {},
) {
  const settingsPath = resolveMcpSettingsPath(path.join(dir, 'electron'))
  if (port !== undefined) {
    await writeMcpSettings(settingsPath, {
      version: 1,
      enabled: token.enabled ?? false,
      port,
      token: 'y'.repeat(43),
      tokenIssuedAt: token.issuedAt ?? new Date().toISOString(),
      tokenLifetimeDays: token.lifetimeDays ?? null,
    })
  }
  const appRuntime = {
    paths: { electronDataPath: path.join(dir, 'electron') },
    addDispose: (fn: () => unknown) => disposers.push(fn),
    logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
  } as unknown as AppRuntime
  const feature = createMcpServerFeature(
    { appRuntime },
    {
      getModules: () => options.modules ?? [],
      version: 'test',
      now: options.now,
    },
  )
  const win = { once: vi.fn() }
  const context = feature.createWindowContext({ win } as never)
  const events: McpServerStatus[] = []
  context.onStatusChanged((status) => events.push(status))
  return { feature, context, events, settingsPath }
}

describe('MCP サーバーの機能', () => {
  it('既定は OFF で、起動しても待ち受けず、設定も保存しない', async () => {
    // Arrange
    const { feature, context, settingsPath } = await setup()

    // Act
    await feature.start()
    const status = await context.getStatus()

    // Assert
    expect(status).toMatchObject({ enabled: false, state: 'stopped', error: null })
    await expect(fs.access(settingsPath)).rejects.toThrow()
  })

  it('ON にすると待ち受け、所有者だけが読める設定に保存して、window へ知らせる', async () => {
    // Arrange
    const port = await freePort()
    const { context, events, settingsPath } = await setup(port)

    // Act
    const status = await context.setEnabled({ enabled: true })

    // Assert
    expect(status).toMatchObject({
      enabled: true,
      state: 'running',
      url: `http://127.0.0.1:${port}/mcp`,
    })
    expect(events.at(-1)?.state).toBe('running')
    expect((await fs.stat(settingsPath)).mode & 0o777).toBe(0o600)
    const response = await fetch(status.url, { method: 'POST' })
    expect(response.status).toBe(401)
  })

  it('トークンを作り直すと、前のトークンでは通らない', async () => {
    // Arrange
    const port = await freePort()
    const { context } = await setup(port)
    const before = await context.setEnabled({ enabled: true })

    // Act
    const after = await context.regenerateToken()
    const response = await fetch(after.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${before.token}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    })

    // Assert
    expect(after.token).not.toBe(before.token)
    expect(response.status).toBe(401)
  })

  it('ポートが使われていれば、理由を出して止まったままにする', async () => {
    // Arrange
    const blocker = http.createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    disposers.push(() => new Promise<void>((resolve) => blocker.close(() => resolve())))
    const { port } = blocker.address() as AddressInfo
    const { context } = await setup(port)

    // Act
    const status = await context.setEnabled({ enabled: true })

    // Assert
    expect(status).toMatchObject({ enabled: true, state: 'error' })
    expect(status.error).toContain(String(port))
  })

  it('OFF にすると待ち受けをやめる', async () => {
    // Arrange
    const port = await freePort()
    const { context } = await setup(port)
    const running = await context.setEnabled({ enabled: true })

    // Act
    const status = await context.setEnabled({ enabled: false })

    // Assert
    expect(status.state).toBe('stopped')
    await expect(fetch(running.url, { method: 'POST' })).rejects.toThrow()
  })
})

/** トークンを付けてツールの一覧を求め、HTTP の状態と本文を返す。 */
async function listTools(url: string, token: string) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  })
  const text = await response.text()
  // 2025 年版のプロトコルの要求には、SSE で答えることがある
  const data = response.headers.get('content-type')?.includes('text/event-stream')
    ? (text
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .at(-1)
        ?.slice(5) ?? 'null')
    : text
  return { status: response.status, body: JSON.parse(data) as Record<string, any> }
}

describe('トークンの有効期限', () => {
  it('既定は無期限で、期限の項目が無い前の設定も無期限として読む', async () => {
    // Arrange
    const settingsPath = resolveMcpSettingsPath(path.join(dir, 'electron'))
    await fs.mkdir(path.dirname(settingsPath), { recursive: true })
    await fs.writeFile(
      settingsPath,
      JSON.stringify({ version: 1, enabled: true, port: 39_381, token: 'x'.repeat(43) }),
    )
    const now = new Date('2026-12-06T00:00:00.000Z')

    // Act
    const settings = await readMcpSettings(settingsPath, now)

    // Assert
    expect(settings).toMatchObject({
      token: 'x'.repeat(43),
      tokenLifetimeDays: null,
      tokenIssuedAt: now.toISOString(),
    })
  })

  it('期限を決めると、発行した日時から数えた期限を出し、期限内は使える', async () => {
    // Arrange
    const issuedAt = new Date(Date.now() - DAY_MS).toISOString()
    const { context } = await setup(await freePort(), { issuedAt })
    await context.setEnabled({ enabled: true })

    // Act
    const status = await context.setTokenLifetime({ days: 7 })
    const { status: httpStatus } = await listTools(status.url, status.token)

    // Assert
    expect(status).toMatchObject({ tokenLifetimeDays: 7, tokenExpired: false })
    expect(status.tokenExpiresAt).toBe(new Date(Date.parse(issuedAt) + 7 * DAY_MS).toISOString())
    expect(httpStatus).toBe(200)
  })

  it('期限が過ぎたトークンは断り、理由を返す', async () => {
    // Arrange
    const issuedAt = new Date(Date.now() - 8 * DAY_MS).toISOString()
    const { context } = await setup(await freePort(), { issuedAt, lifetimeDays: 7 })

    // Act
    const status = await context.setEnabled({ enabled: true })
    const response = await listTools(status.url, status.token)

    // Assert
    expect(status.tokenExpired).toBe(true)
    expect(response.status).toBe(401)
    expect(response.body.error.message).toContain('期限が切れました')
  })

  it('失効させて新しく発行すると、前のトークンは断り、新しいトークンは今から数えた期限で使える', async () => {
    // Arrange
    const issuedAt = new Date(Date.now() - 8 * DAY_MS).toISOString()
    const { context } = await setup(await freePort(), { issuedAt, lifetimeDays: 7 })
    const before = await context.setEnabled({ enabled: true })

    // Act
    const after = await context.regenerateToken()
    const oldToken = await listTools(after.url, before.token)
    const newToken = await listTools(after.url, after.token)

    // Assert
    expect(after).toMatchObject({ tokenExpired: false, tokenLifetimeDays: 7 })
    expect(Date.parse(after.tokenIssuedAt)).toBeGreaterThan(Date.parse(issuedAt))
    expect(oldToken.status).toBe(401)
    expect(newToken.status).toBe(200)
  })

  it('動いている間に期限が来たら、window へ期限切れを知らせる', async () => {
    // Arrange
    const issuedAt = new Date(Date.now() - DAY_MS + 100).toISOString()
    const { context, events } = await setup(await freePort(), { issuedAt, lifetimeDays: 1 })
    await context.setEnabled({ enabled: true })

    // Act
    await vi.waitFor(() => expect(events.at(-1)?.tokenExpired).toBe(true), { timeout: 2000 })

    // Assert
    expect(events.at(-1)?.state).toBe('running')
  })
})

/** 書き込むツール 2 つ（自動承認できる `createTodo` と、できない `mergeTags`）を持つまとまり。 */
function writeToolModule(executed: string[]): AppToolModule {
  const tool = (name: string) => ({
    name,
    description: `${name} のテスト`,
    needsApproval: true,
    execute: () => {
      executed.push(name)
      return { message: '書きました' }
    },
  })
  return {
    group: {
      id: 'test-write',
      definitions: [
        { name: 'createTodo', needsApproval: true },
        { name: 'mergeTags', needsApproval: true },
      ],
    },
    create: () => [tool('createTodo'), tool('mergeTags')] as never,
  }
}

/** トークンを付けてツールを呼び、結果がエラーかを返す。 */
async function callTool(status: McpServerStatus, name: string, args: Record<string, unknown> = {}) {
  const response = await fetch(status.url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${status.token}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  })
  const text = await response.text()
  const data = text.includes('data:')
    ? text
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .at(-1)!
        .slice(5)
    : text
  return (JSON.parse(data) as { result: { isError?: boolean } }).result
}

describe('承認待ちの書き込み', () => {
  it.each([
    ['OFF', (context: McpServerContext) => context.setEnabled({ enabled: false })],
    ['トークンの再発行', (context: McpServerContext) => context.regenerateToken()],
  ])('%s で承認待ちを取り消し、古い通知への回答を無視する', async (_, change) => {
    const executed: string[] = []
    const { context, settingsPath } = await setup(
      await freePort(),
      {},
      { modules: [writeToolModule(executed)] },
    )
    await context.setEnabled({ enabled: true })
    const requested: string[] = []
    const settled: string[] = []
    context.onApprovalRequested(({ id }) => requested.push(id))
    context.onApprovalSettled(({ id }) => settled.push(id))
    const write = vi.fn()
    const bridge = createBridge({ readConfig: () => readMcpSettings(settingsPath), fetch, write })
    const response = bridge.handle(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 42,
        method: 'tools/call',
        params: { name: 'createTodo', arguments: {} },
      }),
    )
    await vi.waitFor(() => expect(requested).toHaveLength(1))

    await change(context)
    const canceled = [...settled]
    await context.respondApproval({ id: requested[0]!, approved: true })
    await response

    expect(executed).toEqual([])
    expect(canceled).toEqual(requested)
    // 停止時の切断とツールの拒否、どちらでも中継は失敗を一度だけ返す。
    expect(write).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 42 }))
    const reply = write.mock.calls[0]![0]
    expect(reply.error ?? reply.result?.isError).toBeTruthy()
  })
})

describe('書き込みの自動承認', () => {
  it('既定は毎回承認で、自動承認できるツールの名前を出す', async () => {
    // Arrange
    const { context } = await setup(await freePort(), {}, { modules: [writeToolModule([])] })

    // Act
    const status = await context.setEnabled({ enabled: true })

    // Assert
    expect(status.autoApprove).toBeNull()
    expect(status.autoApprovableTools).toEqual(['createTodo'])
  })

  it('待ち受けていなければ、始められない', async () => {
    // Arrange
    const { context } = await setup(await freePort())

    // Act
    const started = context.startAutoApprove({ minutes: 15 })

    // Assert
    await expect(started).rejects.toThrow('待ち受けていません')
  })

  it('選べない長さでは始められない', async () => {
    // Arrange
    const { context } = await setup(await freePort())
    await context.setEnabled({ enabled: true })

    // Act
    const started = context.startAutoApprove({ minutes: 5 as never })

    // Assert
    await expect(started).rejects.toThrow('長さが正しくありません')
  })

  it('自動承認の間は、許可したツールを承認を求めずに実行して知らせ、ほかの書き込みは承認を求める', async () => {
    // Arrange
    const executed: string[] = []
    const { context } = await setup(await freePort(), {}, { modules: [writeToolModule(executed)] })
    await context.setEnabled({ enabled: true })
    const status = await context.startAutoApprove({ minutes: 15 })
    const autoApproved: string[] = []
    context.onAutoApproved(({ toolName }) => autoApproved.push(toolName))
    const requested: string[] = []
    context.onApprovalRequested(({ id, toolName }) => {
      requested.push(toolName)
      void context.respondApproval({ id, approved: false })
    })

    // Act
    const created = await callTool(status, 'createTodo')
    const merged = await callTool(status, 'mergeTags')

    // Assert
    expect(created.isError).toBeFalsy()
    expect(merged.isError).toBe(true)
    expect(executed).toEqual(['createTodo'])
    expect(autoApproved).toEqual(['createTodo'])
    expect(requested).toEqual(['mergeTags'])
  })

  it('自動承認した更新が失敗したときは成功の通知を送らない', async () => {
    const service = createTodoService({ storage: createTodoMemoryStorage() })
    const { context } = await setup(
      await freePort(),
      {},
      {
        modules: [{ group: todoToolGroup, create: () => createTodoTools(async () => service) }],
      },
    )
    await context.setEnabled({ enabled: true })
    const status = await context.startAutoApprove({ minutes: 15 })
    const notified = vi.fn()
    context.onAutoApproved(notified)

    const result = await callTool(status, 'updateTodo', { id: 'missing', title: '更新' })

    expect(result.isError).toBe(true)
    expect(notified).not.toHaveBeenCalled()
  })

  it('知らせる画面が無い間は、自動承認の対象でも実行しない', async () => {
    // Arrange
    const executed: string[] = []
    const { context } = await setup(await freePort(), {}, { modules: [writeToolModule(executed)] })
    await context.setEnabled({ enabled: true })
    const status = await context.startAutoApprove({ minutes: 15 })

    // Act
    const result = await callTool(status, 'createTodo')

    // Assert
    expect(result.isError).toBe(true)
    expect(executed).toEqual([])
  })

  it('期限が過ぎたら、毎回承認に戻る', async () => {
    // Arrange
    let time = Date.now()
    const executed: string[] = []
    const { context } = await setup(
      await freePort(),
      {},
      { modules: [writeToolModule(executed)], now: () => time },
    )
    await context.setEnabled({ enabled: true })
    const started = await context.startAutoApprove({ minutes: 15 })
    context.onAutoApproved(() => {})
    context.onApprovalRequested(({ id }) => void context.respondApproval({ id, approved: false }))

    // Act
    time += 15 * 60 * 1000
    const result = await callTool(started, 'createTodo')
    const status = await context.getStatus()

    // Assert
    expect(started.autoApprove?.until).toBe(new Date(time).toISOString())
    expect(result.isError).toBe(true)
    expect(executed).toEqual([])
    expect(status.autoApprove).toBeNull()
  })

  it('アプリを終了するまでを選ぶと、期限を持たない', async () => {
    // Arrange
    const { context } = await setup(await freePort())
    await context.setEnabled({ enabled: true })

    // Act
    const status = await context.startAutoApprove({ minutes: null })

    // Assert
    expect(status.autoApprove).toMatchObject({ until: null })
  })

  it.each([
    ['止める', (context: McpServerContext) => context.stopAutoApprove()],
    ['OFF にする', (context: McpServerContext) => context.setEnabled({ enabled: false })],
    ['トークンを発行し直す', (context: McpServerContext) => context.regenerateToken()],
  ])('%sと、毎回承認に戻り、window へ知らせる', async (_name, act) => {
    // Arrange
    const { context, events } = await setup(await freePort())
    await context.setEnabled({ enabled: true })
    await context.startAutoApprove({ minutes: 60 })

    // Act
    const status = await act(context)

    // Assert
    expect(status.autoApprove).toBeNull()
    expect(events.at(-1)?.autoApprove).toBeNull()
  })
})
