import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toolDefinition } from '@tanstack/ai'
import type * as TanStackAi from '@tanstack/ai'
import type { StreamChunk, TextOptions, Tool, UIMessage } from '@tanstack/ai'
import { uiMessagesToWire } from '@tanstack/ai/client'
import type { FakeResponse } from '@tanstack/ai/testing'
import { z } from 'zod'

import type { ChatRequest, ChatResponse } from '@repo/ai/chat'
import type { TodoService } from '@repo/todo'
import { getAiChatApi } from '@your-app-name/api/ai-chat'
import type { AiChatContext } from '@your-app-name/api/ai-chat'

import type { AppRuntime } from '../../app/app-runtime'
import type { WindowHost } from '../../app/feature'
import { createAiChatFeature } from './feature'

type FakeChatStreamOptions = {
  messages: Array<{ role: string; content?: unknown }>
  tools?: Array<{ name: string }>
  systemPrompts?: unknown[]
}

const fakes = vi.hoisted(() => ({
  encryptionAvailable: vi.fn(() => true),
  chatStream: vi.fn<(options: FakeChatStreamOptions) => FakeResponse>(),
}))

// 公式 fake adapter でモデル応答だけを制御し、chat エンジンを実行する。
vi.mock('@tanstack/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof TanStackAi>()
  const { fakeText } = await import('@tanstack/ai/testing')
  return {
    ...actual,
    chat: (options: Parameters<typeof actual.chat>[0]) => {
      const adapter = fakeText()
      adapter.setResponses(
        Array.from(
          { length: 10 },
          () =>
            ({ request }: { request: TextOptions }) =>
              fakes.chatStream(request),
        ),
      )
      return actual.chat({ ...options, adapter })
    },
  }
})

const featureOptions = {
  services: { getTodoService: async () => ({}) as TodoService },
  openExternal: async () => {},
}

vi.mock('electron', () => ({
  nativeTheme: { themeSource: 'system' },
  safeStorage: { isEncryptionAvailable: fakes.encryptionAvailable },
}))

/**
 * モデルのツール呼び出しを公式 fake adapter の応答として定義する。
 * @param toolCallId - 呼び出しを識別する ID
 * @param toolName - モデルが呼ぶツール名
 * @param input - モデルが指定する引数
 * @returns ツール呼び出しを含むモデル応答
 */
function toolCallTurn(toolCallId: string, toolName: string, input: unknown): FakeResponse {
  return { toolCalls: [{ id: toolCallId, name: toolName, input }] }
}

/**
 * 文章だけを返すモデル応答を定義する。
 * @param text - モデルが返す本文
 * @returns ツール呼び出しを含まないモデル応答
 */
function textTurn(text: string): FakeResponse {
  return { text }
}

/** API の検証用に、セッションを自身の中に保持する context を作る。 */
function createFakeContext(overrides: Partial<AiChatContext> = {}): AiChatContext {
  let session: ReturnType<AiChatContext['getAiChatSession']> = null
  return {
    getAiChatSession: () => session,
    setAiChatSession: (next) => {
      session = next
    },
    createTools: () => [],
    getSystemPrompts: () => [],
    ...overrides,
  }
}

const userMessages: UIMessage[] = [
  { id: 'user-1', role: 'user', parts: [{ type: 'text', content: 'こんにちは' }] },
]

/**
 * 標準の wire 変換を使い、UI 履歴から AG-UI 要求を作る。
 * @param messages - 送信する履歴。省略時は最初のユーザーメッセージ
 * @param id - 配送と実行を識別する ID。省略時は request
 * @returns 配送 ID を付けた標準 AG-UI 要求
 */
function createRequest(messages: UIMessage[] = userMessages, id = 'request') {
  return {
    messages: uiMessagesToWire(messages),
    threadId: 'thread',
    runId: id,
    tools: [],
    context: [],
    forwardedProps: {},
    state: null,
    id,
  } satisfies ChatRequest & { id: string }
}

/** 応答を購読して要求を実行し、完了またはエラーまでの応答を返す。 */
async function runChat<TKey>(
  api: ReturnType<typeof getAiChatApi<TKey>>,
  key: TKey,
  messages: UIMessage[] = userMessages,
) {
  const responses: ChatResponse[] = []
  const dispose = api.on.chunk(key)((response) => responses.push(response))
  await api.chat(key)(createRequest(messages))
  await vi.waitFor(() => {
    expect(responses.at(-1)?.type).toMatch(/^(done|error)$/)
  })
  dispose()
  return {
    responses,
    chunks: responses.flatMap((response) => (response.type === 'chunk' ? [response.chunk] : [])),
  }
}

/**
 * RUN_FINISHED が公開した標準 Interrupt を取り出す。
 * @param chunks - 受信したストリームイベント
 * @returns 停止した実行が公開した Interrupt の一覧
 */
function findInterrupts(chunks: StreamChunk[]) {
  return chunks.flatMap((chunk) =>
    chunk.type === 'RUN_FINISHED' && chunk.outcome?.type === 'interrupt'
      ? chunk.outcome.interrupts
      : [],
  )
}

/** 各要求でモデルへ広告されたツール名を返す。 */
function advertisedToolNames() {
  return fakes.chatStream.mock.calls.map(([options]) =>
    (options.tools ?? []).map((tool) => tool.name),
  )
}

const greetToolDef = toolDefinition({
  name: 'fixture_greet',
  description: 'テスト用の server ツール',
  inputSchema: z.object({ target: z.string() }),
  outputSchema: z.object({ message: z.string() }),
})

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new Error('テスト中の外部通信は禁止'))),
  )
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  fakes.chatStream.mockReset()
  fakes.chatStream.mockImplementation(() => textTurn('完了'))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('aiChat.chatGpt', () => {
  it('呼び出し元のウィンドウに接続操作を渡し、トークン取得は公開しない', async () => {
    // Arrange
    const redirectUri = 'http://127.0.0.1:32123/auth/callback'
    const authorizationUrl = 'https://auth.openai.com/api/accounts/authorize'
    const signIn = {
      clientId: 'client',
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: Date.now() + 60_000,
    }
    const connection = {
      prepare: vi.fn(async () => redirectUri),
      authorize: vi.fn(async () => redirectUri + '?code=code'),
      cancel: vi.fn(),
      save: vi.fn(),
      status: vi.fn(async () => ({ connected: true })),
      disconnect: vi.fn(),
      accessToken: vi.fn(),
    }
    const contexts = { a: createFakeContext(), b: createFakeContext({ chatGpt: connection }) }
    const { chatGpt } = getAiChatApi((key: 'a' | 'b') => contexts[key])

    // Act
    const uri = await chatGpt.prepare('b')()
    const callback = await chatGpt.authorize('b')(authorizationUrl)
    await chatGpt.save('b')(signIn)
    await chatGpt.cancel('b')()
    const status = await chatGpt.getStatus('b')()
    await chatGpt.disconnect('b')()

    // Assert
    expect(uri).toBe(redirectUri)
    expect(connection.authorize).toHaveBeenCalledWith(authorizationUrl)
    expect(callback).toBe(redirectUri + '?code=code')
    expect(connection.save).toHaveBeenCalledWith(signIn)
    expect(connection.cancel).toHaveBeenCalledOnce()
    expect(status).toEqual({ connected: true })
    expect(connection.disconnect).toHaveBeenCalledOnce()
    expect(chatGpt).not.toHaveProperty('accessToken')
    expect(connection.accessToken).not.toHaveBeenCalled()
  })
})

describe('getAiChatApi に注入したツール構成', () => {
  it('能力を注入した独自 server ツールを実行し、結果をモデルへ返す', async () => {
    // Arrange
    const getPrefix = vi.fn(() => 'こんにちは')
    const greetTool = greetToolDef.server(async ({ target }) => ({
      message: `${getPrefix()}、${target}`,
    }))
    fakes.chatStream.mockImplementationOnce(() =>
      toolCallTurn('call-1', 'fixture_greet', { target: 'ピカチュウ' }),
    )
    const context = createFakeContext({ createTools: () => [greetTool] })
    const api = getAiChatApi(() => context)

    // Act
    const { responses } = await runChat(api, 'window')

    // Assert
    expect(responses.at(-1)?.type).toBe('done')
    expect(advertisedToolNames()).toEqual([['fixture_greet'], ['fixture_greet']])
    const toolMessage = fakes.chatStream.mock.calls[1]?.[0].messages.find(
      (message) => message.role === 'tool',
    )
    expect(toolMessage?.content).toContain('こんにちは、ピカチュウ')
  })

  it('非同期の factory が解決したツールをモデルへ渡す', async () => {
    // Arrange
    const greetTool = greetToolDef.server(async () => ({ message: 'ok' }))
    const context = createFakeContext({ createTools: () => Promise.resolve([greetTool]) })
    const api = getAiChatApi(() => context)

    // Act
    await runChat(api, 'window')

    // Assert
    expect(advertisedToolNames()).toEqual([['fixture_greet']])
  })

  it('空のツール一覧でも要求を完了する', async () => {
    // Arrange
    const context = createFakeContext({ createTools: () => [] })
    const api = getAiChatApi(() => context)

    // Act
    const { responses } = await runChat(api, 'window')

    // Assert
    expect(advertisedToolNames()).toEqual([[]])
    expect(responses.at(-1)?.type).toBe('done')
  })

  it('注入したプロンプトを要求ごとに評価してモデルへ渡す', async () => {
    // Arrange
    const getSystemPrompts = vi
      .fn<AiChatContext['getSystemPrompts']>()
      .mockReturnValueOnce(['最初の方針'])
      .mockReturnValueOnce(['次の方針'])
    const context = createFakeContext({ getSystemPrompts })
    const api = getAiChatApi(() => context)

    // Act
    await runChat(api, 'window')
    await runChat(api, 'window')

    // Assert
    expect(fakes.chatStream.mock.calls.map(([options]) => options.systemPrompts)).toEqual([
      ['最初の方針'],
      ['次の方針'],
    ])
  })

  it('ツールを要求ごとに生成し、window ごとの構成を混ぜない', async () => {
    // Arrange
    const createWindowATools = vi.fn<AiChatContext['createTools']>(() => [
      greetToolDef.server(async () => ({ message: 'a' })),
    ])
    const createWindowBTools = vi.fn<AiChatContext['createTools']>(() => [])
    const contexts = {
      a: createFakeContext({ createTools: createWindowATools }),
      b: createFakeContext({ createTools: createWindowBTools }),
    }
    const api = getAiChatApi((key: 'a' | 'b') => contexts[key])

    // Act
    await runChat(api, 'a')
    await runChat(api, 'b')
    await runChat(api, 'a')

    // Assert
    expect(createWindowATools).toHaveBeenCalledTimes(2)
    expect(createWindowBTools).toHaveBeenCalledTimes(1)
    expect(advertisedToolNames()).toEqual([['fixture_greet'], [], ['fixture_greet']])
  })

  it('client ツールの定義を広告し、実行は renderer へ依頼する', async () => {
    // Arrange
    const clientToolDef = toolDefinition({
      name: 'fixture_client',
      description: 'テスト用の client ツール',
      inputSchema: z.object({ value: z.string() }),
    })
    fakes.chatStream.mockImplementationOnce(() =>
      toolCallTurn('call-1', 'fixture_client', { value: 'x' }),
    )
    const context = createFakeContext({ createTools: () => [clientToolDef] })
    const api = getAiChatApi(() => context)

    // Act
    const { chunks } = await runChat(api, 'window')

    // Assert
    expect(advertisedToolNames()).toEqual([['fixture_client']])
    expect(findInterrupts(chunks)).toEqual([
      expect.objectContaining({
        toolCallId: 'call-1',
        metadata: expect.objectContaining({
          'tanstack:interruptBinding': expect.objectContaining({ kind: 'client-tool-execution' }),
        }),
      }),
    ])
  })

  it.each<[string, Partial<AiChatContext>]>([
    [
      'ツール factory の reject',
      { createTools: () => Promise.reject(new Error('構成に失敗しました')) },
    ],
    [
      'プロンプト取得の throw',
      {
        getSystemPrompts: () => {
          throw new Error('構成に失敗しました')
        },
      },
    ],
  ])('%s を error イベントとして通知する', async (_label, overrides) => {
    // Arrange
    const context = createFakeContext(overrides)
    const api = getAiChatApi(() => context)
    const responses: ChatResponse[] = []
    const dispose = api.on.chunk('window')((response) => responses.push(response))

    // Act
    await api.chat('window')(createRequest())

    // Assert
    await vi.waitFor(() => {
      expect(responses).toEqual([{ type: 'error', id: 'request', error: '構成に失敗しました' }])
    })
    expect(fakes.chatStream).not.toHaveBeenCalled()
    dispose()
  })
})

describe('createAiChatFeature', () => {
  const windowHost = {} as WindowHost

  /**
   * desktop の構成に必要な能力だけを持つ機能を作る。
   * @param retrieveSecret - ツール実行時に secret を取得する能力
   * @param warn - secret の取得失敗を記録する能力
   * @returns 一時保存先を使うチャット機能
   */
  function createFeature(retrieveSecret: () => Promise<string>, warn: () => void) {
    return createAiChatFeature(
      {
        appRuntime: {
          secretStorage: { retrieveSecret },
          logger: { warn },
        } as unknown as AppRuntime,
      },
      featureOptions,
    )
  }

  /** desktop の構成に必要な能力だけを持つ context を作る。 */
  function setup(retrieveSecret = vi.fn(async () => 'secret')) {
    const warn = vi.fn()
    const context = createFeature(retrieveSecret, warn).createWindowContext(windowHost)
    return { context, retrieveSecret, warn }
  }

  /** 構成済みのツールを名前で取り出す。 */
  async function getTool(context: AiChatContext, name: string): Promise<Tool> {
    const tools = (await context.createTools('gpt-oss:20b')) as NonNullable<TextOptions['tools']>
    const tool = tools.find((candidate) => candidate.name === name)
    if (!tool) {
      throw new Error(`ツールがありません: ${name}`)
    }
    return tool
  }

  it('設定の状態取得と未接続の送信では OS 確認を行わず、ボタンの準備操作で初めて保存値を復元する', async () => {
    // Arrange
    const retrieveSecret = vi.fn(async () => JSON.stringify({ openai: 'saved-access' }))
    const context = createAiChatFeature(
      { appRuntime: { secretStorage: { retrieveSecret } } as unknown as AppRuntime },
      featureOptions,
    ).createWindowContext(windowHost)
    fakes.encryptionAvailable.mockClear()

    // Act
    const before = await context.chatGpt!.status()
    await expect(context.chatGpt!.accessToken()).rejects.toThrow('サインインしてください')

    // Assert
    expect(before).toEqual({ connected: false, persistent: undefined })
    expect(fakes.encryptionAvailable).not.toHaveBeenCalled()
    expect(retrieveSecret).not.toHaveBeenCalled()

    // Act
    const redirectUri = await context.chatGpt!.prepare()
    const after = await context.chatGpt!.status()

    // Assert
    expect(redirectUri).toBeNull()
    expect(after).toEqual({ connected: true, persistent: true })
    expect(fakes.encryptionAvailable).toHaveBeenCalledTimes(1)
    expect(retrieveSecret).toHaveBeenCalledTimes(1)
  })

  it('ChatGPT では Ollama の検索を構成せず、検索キーを取得しない', async () => {
    // Arrange
    const { context, retrieveSecret } = setup()

    // Act
    const tools = await context.createTools('chatgpt/gpt-6-luna')
    const names = (tools ?? []).map((tool) => tool.name)

    // Assert
    expect(names).toContain('web_search')
    expect(names).not.toContain('webSearch')
    expect(retrieveSecret).not.toHaveBeenCalled()
  })

  it('汎用とアプリ固有のツールを名前の重複なく、同じ承認設定と実行環境で構成する', async () => {
    // Arrange
    const { context } = setup()

    // Act
    const tools = (await context.createTools('gpt-oss:20b')) as NonNullable<TextOptions['tools']>

    // Assert
    expect(
      tools.map((tool) => ({
        name: tool.name,
        needsApproval: tool.needsApproval ?? false,
        executesOnServer: tool.execute !== undefined,
      })),
    ).toEqual([
      { name: 'clock', needsApproval: false, executesOnServer: false },
      { name: 'webSearch', needsApproval: true, executesOnServer: true },
      { name: 'switch_theme_dark', needsApproval: false, executesOnServer: true },
      { name: 'switch_theme_light', needsApproval: false, executesOnServer: true },
      { name: 'listTodos', needsApproval: false, executesOnServer: true },
      { name: 'createTodo', needsApproval: true, executesOnServer: true },
      { name: 'updateTodo', needsApproval: true, executesOnServer: true },
      { name: 'setTodoCompleted', needsApproval: true, executesOnServer: true },
    ])
    expect(new Set(tools.map((tool) => tool.name)).size).toBe(tools.length)
  })

  it('プロンプトで利用を指示するツールは構成に含まれている', async () => {
    // Arrange
    const { context } = setup()
    const tools = (await context.createTools('gpt-oss:20b')) as NonNullable<TextOptions['tools']>

    // Act
    const mentionedNames = context
      .getSystemPrompts()
      .flatMap((prompt) => [...prompt.matchAll(/`([^`]+)`/g)].map((match) => match[1]))

    // Assert
    expect(mentionedNames).toContain('listTodos')
    expect(tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(mentionedNames))
  })

  it('API key はツールの生成時に取得せず、Web 検索の実行時に取得する', async () => {
    // Arrange: 空の key で止まるため外部通信は発生しない
    const retrieveSecret = vi.fn(async () => '')
    const { context } = setup(retrieveSecret)

    // Act
    const webSearch = await getTool(context, 'webSearch')
    const callsAfterCreate = retrieveSecret.mock.calls.length
    const execution = webSearch.execute?.({ query: 'ピカチュウ' })

    // Assert
    await expect(execution).rejects.toThrow('OLLAMA_API_KEY is not set')
    expect(callsAfterCreate).toBe(0)
    expect(retrieveSecret.mock.calls).toEqual([['OLLAMA_API_KEY']])
  })

  it('secret の取得に失敗したら警告して未設定として扱う', async () => {
    // Arrange
    const { context, warn } = setup(vi.fn(() => Promise.reject(new Error('not found'))))
    const webSearch = await getTool(context, 'webSearch')

    // Act
    const execution = webSearch.execute?.({ query: 'ピカチュウ' })

    // Assert
    await expect(execution).rejects.toThrow('OLLAMA_API_KEY is not set')
    expect(warn).toHaveBeenCalledWith('OLLAMA_API_KEY is not set in secret storage')
  })

  describe('window ごとのセッション', () => {
    /** 同じ機能から二つの window の context を作り、API へ接続する。 */
    function setupWindows() {
      const feature = createFeature(vi.fn(), vi.fn())
      const contexts = {
        a: feature.createWindowContext(windowHost),
        b: feature.createWindowContext(windowHost),
      }
      return { contexts, api: getAiChatApi((key: 'a' | 'b') => contexts[key]) }
    }

    /** 指定 window の応答を購読し、受け取った応答と解除処理を返す。 */
    function subscribe(api: ReturnType<typeof setupWindows>['api'], key: 'a' | 'b') {
      const responses: ChatResponse[] = []
      const dispose = api.on.chunk(key)((response) => responses.push(response))
      return { responses, dispose }
    }

    it('二つの window を交互に操作しても応答とセッションを混ぜない', async () => {
      // Arrange
      const { api } = setupWindows()
      const windowA = subscribe(api, 'a')
      const windowB = subscribe(api, 'b')

      // Act
      await api.chat('a')(createRequest(userMessages, 'request-a'))
      await vi.waitFor(() => expect(windowA.responses.at(-1)?.type).toBe('done'))
      await api.chat('b')(createRequest(userMessages, 'request-b'))
      await vi.waitFor(() => expect(windowB.responses.at(-1)?.type).toBe('done'))
      windowA.dispose()
      windowB.dispose()

      // Assert
      expect(new Set(windowA.responses.map(({ id }) => id))).toEqual(new Set(['request-a']))
      expect(new Set(windowB.responses.map(({ id }) => id))).toEqual(new Set(['request-b']))
    })

    it('同じ window の複数の会話を並行して生成し、片方が先に終わっても応答を失わない', async () => {
      // Arrange
      const { api } = setupWindows()
      const { responses, dispose } = subscribe(api, 'a')
      const typesOf = (id: string) => responses.filter((r) => r.id === id).map((r) => r.type)

      // Act: 2 つを並行して動かし、終わった後に 3 つ目を続ける
      await Promise.all(
        ['first', 'second'].map((id) => api.chat('a')(createRequest(userMessages, id))),
      )
      await api.chat('a')(createRequest(userMessages, 'third'))
      await vi.waitFor(() => expect(typesOf('third').at(-1)).toBe('done'))
      dispose()

      // Assert
      expect(typesOf('first')).toEqual(typesOf('third'))
      expect(typesOf('second')).toEqual(typesOf('third'))
      expect(typesOf('third').length).toBeGreaterThan(1)
    })

    it('実行後に購読しても応答を受け取り、他の window のセッションは作らない', async () => {
      // Arrange
      const { api, contexts } = setupWindows()

      // Act
      await api.chat('a')(createRequest(userMessages, 'request-a'))
      const windowA = subscribe(api, 'a')
      await vi.waitFor(() => expect(windowA.responses.at(-1)?.type).toBe('done'))
      const sessionOfOtherWindow = contexts.b.getAiChatSession()
      windowA.dispose()

      // Assert
      expect(windowA.responses.at(-1)).toEqual({ type: 'done', id: 'request-a' })
      expect(sessionOfOtherWindow).toBeNull()
    })
  })

  describe('承認が必要なツール', () => {
    /** desktop の構成を API へ接続する。 */
    function setupApi() {
      const { context, retrieveSecret } = setup()
      return { api: getAiChatApi(() => context), retrieveSecret }
    }

    it('承認前は実行せず、承認を要求する', async () => {
      // Arrange
      fakes.chatStream.mockImplementationOnce(() =>
        toolCallTurn('call-1', 'webSearch', { query: '検索語' }),
      )

      const { api, retrieveSecret } = setupApi()

      // Act
      const { chunks } = await runChat(api, 'window')

      // Assert
      expect(findInterrupts(chunks)).toEqual([
        expect.objectContaining({
          toolCallId: 'call-1',
          metadata: expect.objectContaining({
            'tanstack:interruptBinding': expect.objectContaining({ kind: 'tool-approval' }),
          }),
        }),
      ])
      expect(retrieveSecret).not.toHaveBeenCalled()
    })

    // 承認・拒否後の再開は web の chat-client-tools.test.ts で
    // useChat → IPC adapter → API → chat の往復を通して検証する。
  })
})
