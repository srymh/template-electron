/**
 * stdio だけに対応する MCP のクライアント（Claude Desktop など）と、アプリの MCP サーバー（HTTP）をつなぐ中継。
 * クライアントが 1 行ずつ送る JSON-RPC を `/mcp` へ POST し、応答（JSON か SSE）を 1 行ずつ返す。
 * 接続先とトークンはアプリの設定ファイルから毎回読むので、トークンを作り直してもクライアントの設定は変えなくてよい。
 */

/** 中継が使う、アプリの設定（`electron/mcp-server.json`）の一部。 */
export type BridgeConfig = { enabled: boolean; port: number; token: string }

type JsonRpcMessage = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  result?: { protocolVersion?: unknown }
}

export type BridgeOptions = {
  /** アプリの設定を読む。読めなければ `null` */
  readConfig: () => Promise<BridgeConfig | null>
  fetch: typeof globalThis.fetch
  /** クライアントへ 1 件の JSON-RPC を送る */
  write: (message: unknown) => void
}

/** アプリが動いていない・OFF のときに返す説明。 */
export const UNAVAILABLE_MESSAGE =
  'アプリが起動していないか、設定画面で MCP サーバーが OFF になっています'

const errorResponse = (id: string | number | null, message: string) => ({
  jsonrpc: '2.0',
  id,
  error: { code: -32_000, message },
})

/** SSE の本文から、`data:` の JSON-RPC を取り出す。 */
export function parseSse(text: string): unknown[] {
  return text
    .split(/\r?\n\r?\n/u)
    .map((event) =>
      event
        .split(/\r?\n/u)
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).replace(/^ /u, ''))
        .join('\n'),
    )
    .filter((data) => data !== '')
    .map((data) => JSON.parse(data) as unknown)
}

/**
 * 中継を作る。`handle` にクライアントからの 1 行を渡す。
 * 要求は並行して送る（承認を待つ書き込みが、ほかの要求を止めないように）。
 */
export function createBridge({ readConfig, fetch, write }: BridgeOptions) {
  // initialize で決まった版を、以降の要求のヘッダーに付ける
  let protocolVersion: string | null = null

  const handle = async (line: string) => {
    if (line.trim() === '') return
    let message: JsonRpcMessage
    try {
      message = JSON.parse(line) as JsonRpcMessage
    } catch {
      write({ jsonrpc: '2.0', id: null, error: { code: -32_700, message: 'Parse error' } })
      return
    }
    const isRequest = message.method !== undefined && message.id !== undefined
    const fail = (reason: string) => {
      if (isRequest) write(errorResponse(message.id ?? null, reason))
    }

    const config = await readConfig()
    if (!config?.enabled) return fail(UNAVAILABLE_MESSAGE)
    let response: Response
    try {
      response = await fetch(`http://127.0.0.1:${config.port}/mcp`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.token}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          ...(protocolVersion ? { 'mcp-protocol-version': protocolVersion } : {}),
        },
        body: line,
      })
    } catch {
      return fail(UNAVAILABLE_MESSAGE)
    }

    let text: string
    try {
      text = await response.text()
    } catch {
      return fail('MCP サーバーとの接続が応答の受信中に切断されました。実行結果を確認してください')
    }
    // 認証などで断られたときは、サーバーの説明を、この要求への失敗として返す
    if (!response.ok && response.status !== 202) {
      let reason = `アプリの MCP サーバーが ${response.status} を返しました`
      try {
        const message = (JSON.parse(text) as { error?: { message?: unknown } }).error?.message
        if (typeof message === 'string' && message !== '') reason = message
      } catch {
        // 本文が JSON でなければ、状態のコードだけを伝える
      }
      return fail(reason)
    }
    if (response.status === 202 || text.trim() === '') {
      if (!response.ok) fail(`アプリの MCP サーバーが ${response.status} を返しました`)
      return
    }
    let replies: unknown[]
    try {
      replies = response.headers.get('content-type')?.includes('text/event-stream')
        ? parseSse(text)
        : [JSON.parse(text) as unknown]
    } catch {
      return fail(`アプリの MCP サーバーの応答を読めませんでした（${response.status}）`)
    }
    for (const reply of replies) {
      const version = (reply as JsonRpcMessage).result?.protocolVersion
      if (message.method === 'initialize' && typeof version === 'string') protocolVersion = version
      // 認証などで断られたときの JSON-RPC でない応答は、要求への失敗として返す
      if ((reply as JsonRpcMessage).jsonrpc === '2.0') write(reply)
      else fail(`アプリの MCP サーバーが ${response.status} を返しました`)
    }
  }

  return { handle }
}
