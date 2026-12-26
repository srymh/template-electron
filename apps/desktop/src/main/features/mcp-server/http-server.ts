import { timingSafeEqual } from 'node:crypto'
import http from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Readable } from 'node:stream'

import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  originValidationResponse,
} from '@modelcontextprotocol/server'
import type { McpServerFactory } from '@modelcontextprotocol/server'

import { MCP_ENDPOINT_PATH } from './settings'

/** 待ち受けるアドレス。このマシンの中からだけ受ける。 */
export const MCP_HOST = '127.0.0.1'

export type McpHttpServerOptions = {
  port: number
  /** Bearer トークン。一致しない要求は 401 で断る */
  token: string
  /** トークンの期限（ISO 8601）。過ぎたら 401 で断る。省くか `null` なら無期限 */
  tokenExpiresAt?: string | null
  /** 要求ごとに MCP サーバーを作る */
  createServer: McpServerFactory
  onError: (error: Error) => void
}

export type McpHttpServer = {
  /** 待ち受けている URL */
  url: string
  close: () => Promise<void>
}

/** 2 つの文字列を、長さ以外の情報を漏らさずに比べる。 */
function sameSecret(actual: string, expected: string) {
  const a = Buffer.from(actual)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

const jsonError = (status: number, message: string) =>
  new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32_000, message } }), {
    status,
    headers: { 'content-type': 'application/json' },
  })

/** トークンが違うときの説明。 */
export const UNAUTHORIZED_MESSAGE =
  'トークンが違います。アプリの設定画面（外の AI（MCP））の設定をクライアントに登録し直してください'

/** トークンの期限が切れたときの説明。 */
export const TOKEN_EXPIRED_MESSAGE =
  'トークンの期限が切れました。アプリの設定画面（外の AI（MCP））で新しく発行し、クライアントの設定を更新してください'

const unauthorized = (message: string) =>
  new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32_001, message } }), {
    status: 401,
    headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer' },
  })

/**
 * 要求を確かめる。DNS rebinding を防ぐため Host・Origin を localhost に限り、Bearer トークンとその期限を確かめる。
 * @param tokenExpiresAt - トークンの期限（ISO 8601）。無期限なら `null`
 * @param now - 今の日時（ミリ秒）
 * @returns 断るときの応答。通すときは `undefined`
 */
export function rejectRequest(
  request: Request,
  token: string,
  tokenExpiresAt: string | null = null,
  now = Date.now(),
): Response | undefined {
  const rejected =
    hostHeaderValidationResponse(request, localhostAllowedHostnames()) ??
    originValidationResponse(request, localhostAllowedOrigins())
  if (rejected) return rejected
  if (new URL(request.url).pathname !== MCP_ENDPOINT_PATH) return jsonError(404, 'Not found')
  const authorization = request.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(.+)$/iu.exec(authorization)
  if (!match || !sameSecret(match[1]!.trim(), token)) return unauthorized(UNAUTHORIZED_MESSAGE)
  if (tokenExpiresAt !== null && now >= Date.parse(tokenExpiresAt)) {
    return unauthorized(TOKEN_EXPIRED_MESSAGE)
  }
  return undefined
}

/** Node の要求を Web 標準の `Request` にする。 */
function toRequest(req: IncomingMessage, port: number): Request {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const v of value) headers.append(name, v)
    else if (value !== undefined) headers.set(name, value)
  }
  const controller = new AbortController()
  req.once('close', () => {
    if (!req.complete) controller.abort()
  })
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  return new Request(`http://${MCP_HOST}:${port}${req.url ?? '/'}`, {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream<Uint8Array>) : undefined,
    duplex: hasBody ? 'half' : undefined,
    signal: controller.signal,
  } as RequestInit)
}

/** Web 標準の `Response` を Node の応答に書く（SSE の流れもそのまま送る）。 */
async function writeResponse(response: Response, res: ServerResponse) {
  res.statusCode = response.status
  response.headers.forEach((value, name) => res.setHeader(name, value))
  if (!response.body) {
    res.end()
    return
  }
  res.flushHeaders()
  const reader = response.body.getReader()
  res.once('close', () => void reader.cancel().catch(() => {}))
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    res.write(value)
  }
  res.end()
}

/**
 * MCP の Streamable HTTP サーバーを `127.0.0.1` で起動する。
 * @throws ポートが使われているなど、待ち受けられないとき
 */
export async function startMcpHttpServer({
  port,
  token,
  tokenExpiresAt = null,
  createServer,
  onError,
}: McpHttpServerOptions): Promise<McpHttpServer> {
  const handler = createMcpHandler(createServer, { responseMode: 'json', onerror: onError })
  // `port` が 0 のときは空いているポートを使うので、待ち受けた後のポートで URL を作る
  let listeningPort = port
  const server = http.createServer((req, res) => {
    void (async () => {
      try {
        const request = toRequest(req, listeningPort)
        await writeResponse(
          rejectRequest(request, token, tokenExpiresAt) ?? (await handler.fetch(request)),
          res,
        )
      } catch (error) {
        onError(error instanceof Error ? error : new Error(String(error)))
        if (!res.headersSent) await writeResponse(jsonError(500, 'Internal error'), res)
        else res.end()
      }
    })()
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, MCP_HOST, () => {
      server.off('error', reject)
      resolve()
    })
  })
  listeningPort = (server.address() as AddressInfo).port
  return {
    url: `http://${MCP_HOST}:${listeningPort}${MCP_ENDPOINT_PATH}`,
    close: async () => {
      await handler.close()
      server.closeAllConnections()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}
