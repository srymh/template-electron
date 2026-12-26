import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StreamChunk } from '@tanstack/ai'
import { StreamProcessor } from '@tanstack/ai/client'

import { webSearchToolDef } from '../ollama/tools/definition'
import { createChatGptWebSearchTool } from '../openai/tools/web-search'
import { chat } from './chat'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('ChatGPT chat route', () => {
  it('更新済みアクセストークンを Responses API に渡し、ChatGPT 用オプションとツールを使う', async () => {
    // Arrange
    const searchItem = {
      id: 'search-test',
      type: 'web_search_call',
      status: 'completed',
      action: {
        type: 'search',
        query: '最新情報',
        sources: [{ type: 'url', url: 'https://example.com/news' }],
      },
    }
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response(
          'data: ' +
            JSON.stringify({
              type: 'response.completed',
              response: {
                id: 'resp-test',
                status: 'completed',
                output: [
                  searchItem,
                  {
                    id: 'answer-test',
                    type: 'message',
                    role: 'assistant',
                    status: 'completed',
                    content: [{ type: 'output_text', text: '検索した回答', annotations: [] }],
                  },
                ],
                usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
              },
            }) +
            '\n\n',
          { headers: { 'content-type': 'text/event-stream' } },
        ),
    )
    vi.stubGlobal('fetch', fetchImpl)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const getToken = vi.fn(async () => 'chatgpt-access-token')
    const onError = vi.fn()
    const onDone = vi.fn()
    const chunks: StreamChunk[] = []
    const executeOllamaSearch = vi.fn()
    const createTools = vi.fn(() => [
      createChatGptWebSearchTool(),
      webSearchToolDef.server(executeOllamaSearch),
    ])

    // Act
    await chat({
      request: {
        threadId: 'thread-test',
        runId: 'run-test',
        messages: [{ id: 'message-test', role: 'user', content: 'こんにちは' }],
        tools: [
          {
            name: 'webSearch',
            description: '旧クライアントからの Ollama 検索',
            parameters: { type: 'object', properties: {} },
          },
          {
            name: 'clock',
            description: '現在時刻',
            parameters: { type: 'object', properties: {} },
          },
        ],
        context: [],
        state: null,
        forwardedProps: { model: 'chatgpt/gpt-6-luna' },
      },
      createTools,
      getChatGptAccessToken: getToken,
      onChunk: (chunk) => chunks.push(chunk),
      onDone,
      onError,
    })
    const [url, init] = fetchImpl.mock.calls[0]!
    const body = JSON.parse(init!.body as string)
    const processor = new StreamProcessor()
    chunks.forEach((chunk) => processor.processChunk(chunk))
    const searchPart = processor
      .getMessages()
      .flatMap((message) => message.parts)
      .find((part) => part.type === 'tool-call' && part.name === 'web_search')

    // Assert
    expect(String(url)).toBe('https://api.openai.com/v1/responses')
    expect(new Headers(init!.headers).get('authorization')).toBe('Bearer chatgpt-access-token')
    expect(body).toMatchObject({ model: 'gpt-6-luna', store: false, stream: true })
    expect(body.tools).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'clock', type: 'function' })]),
    )
    for (const key of [
      'temperature',
      'top_p',
      'max_output_tokens',
      'metadata',
      'previous_response_id',
    ]) {
      expect(body).not.toHaveProperty(key)
    }
    expect(body.tools.filter((tool: { type: string }) => tool.type !== 'function')).toEqual([
      { type: 'web_search' },
    ])
    expect(body.tools.some((tool: { name?: string }) => tool.name === 'webSearch')).toBe(false)
    expect(body.include).toContain('web_search_call.action.sources')
    expect(createTools).toHaveBeenCalledWith('chatgpt/gpt-6-luna')
    expect(executeOllamaSearch).not.toHaveBeenCalled()
    expect(searchPart).toMatchObject({
      type: 'tool-call',
      name: 'web_search',
      metadata: { providerExecuted: true, sources: [{ url: 'https://example.com/news' }] },
    })
    expect(getToken).toHaveBeenCalledTimes(1)
    expect(onError).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(chunks.some((chunk) => chunk.type === 'RUN_FINISHED')).toBe(true)
  })

  it('未接続なら外部のモデル API を呼ばず、エラーを通知する', async () => {
    // Arrange
    const fetchImpl = vi.fn()
    vi.stubGlobal('fetch', fetchImpl)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onError = vi.fn()

    // Act
    await chat({
      request: {
        threadId: 'thread',
        runId: 'run',
        messages: [],
        tools: [],
        context: [],
        state: null,
        forwardedProps: { model: 'chatgpt/gpt-6-luna' },
      },
      getChatGptAccessToken: async () => {
        throw new Error('サインインしてください')
      },
      onError,
    })

    // Assert
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'サインインしてください' }),
    )
  })
})

describe('モデルごとの検索の分離', () => {
  it('Ollama は従来の検索だけを渡し、ChatGPT の認証を使わない', async () => {
    // Arrange
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            model: 'gpt-oss:20b',
            message: { role: 'assistant', content: '回答' },
            done: true,
          }) + '\n',
        ),
    )
    vi.stubGlobal('fetch', fetchImpl)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const getToken = vi.fn()
    const createTools = vi.fn(() => [webSearchToolDef.server(vi.fn())])
    const onError = vi.fn()

    // Act
    await chat({
      request: {
        threadId: 'ollama-thread',
        runId: 'ollama-run',
        messages: [{ id: 'user', role: 'user', content: 'こんにちは' }],
        tools: [
          {
            name: 'web_search',
            description: '別接続の検索',
            parameters: { type: 'object', properties: {} },
          },
        ],
        context: [],
        state: null,
        forwardedProps: { model: 'gpt-oss:20b' },
      },
      createTools,
      getChatGptAccessToken: getToken,
      onError,
    })
    const [url, init] = fetchImpl.mock.calls[0]!
    const body = JSON.parse(init!.body as string)

    // Assert
    expect(String(url)).toContain('/api/chat')
    expect(body.tools.map((tool: { function: { name: string } }) => tool.function.name)).toEqual([
      'webSearch',
    ])
    expect(createTools).toHaveBeenCalledWith('gpt-oss:20b')
    expect(getToken).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
  })

  it('OpenAI が検索を拒否したら理由を通知し、Ollama へフォールバックしない', async () => {
    // Arrange
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      Response.json(
        {
          error: {
            message: 'Web search is disabled by workspace policy',
            type: 'invalid_request_error',
            code: 'tool_not_allowed',
          },
        },
        { status: 403 },
      ),
    )
    vi.stubGlobal('fetch', fetchImpl)
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const executeOllamaSearch = vi.fn()
    const chunks: StreamChunk[] = []
    const onError = vi.fn()

    // Act
    await chat({
      request: {
        threadId: 'denied-thread',
        runId: 'denied-run',
        messages: [],
        tools: [],
        context: [],
        state: null,
        forwardedProps: { model: 'chatgpt/gpt-6-luna' },
      },
      createTools: () => [
        createChatGptWebSearchTool(),
        webSearchToolDef.server(executeOllamaSearch),
      ],
      getChatGptAccessToken: async () => 'token',
      onError,
      onChunk: (chunk) => chunks.push(chunk),
    })
    const errors = [
      ...onError.mock.calls.map(([error]) => String(error)),
      ...chunks.filter((chunk) => chunk.type === 'RUN_ERROR').map((chunk) => chunk.message),
    ]

    // Assert
    expect(errors.join(' ')).toContain('Web search is disabled by workspace policy')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(String(fetchImpl.mock.calls[0]![0])).toBe('https://api.openai.com/v1/responses')
    expect(executeOllamaSearch).not.toHaveBeenCalled()
  })
})
