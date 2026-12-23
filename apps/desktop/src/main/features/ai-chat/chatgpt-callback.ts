import { createServer } from 'node:http'
import type { Server } from 'node:http'

/**
 * 既定ブラウザーから戻る OAuth コールバックを一度だけ受信する。
 * @param openExternal - OS の既定ブラウザーで認証 URL を開く能力
 * @param timeoutMs - コールバック待機の上限。既定は5分
 * @returns 準備、認証開始、キャンセルと終了時の破棄の窓口
 */
export function createChatGptCallback(
  openExternal: (url: string) => Promise<void>,
  timeoutMs = 5 * 60_000,
) {
  let server: Server | undefined
  let redirectUri: string | undefined
  let expectedState: string | undefined
  let preparing = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let settle: ((result: { url: string } | { error: Error }) => void) | undefined
  let result: Promise<{ url: string } | { error: Error }> | undefined

  const close = () => {
    clearTimeout(timer)
    server?.close()
    server?.closeAllConnections()
    server = undefined
    redirectUri = undefined
    expectedState = undefined
  }
  const finish = (value: { url: string } | { error: Error }) => {
    settle?.(value)
    settle = undefined
    close()
  }
  const cancel = () => finish({ error: new Error('ChatGPT のサインインを中止しました') })

  return {
    /** @returns 127.0.0.1 の一時ポートで待受を始め、redirect URI を返す。 */
    async prepare() {
      if (preparing || server) throw new Error('ChatGPT のサインインはすでに進行中です')
      preparing = true
      result = new Promise((resolve) => {
        settle = resolve
      })
      const listener = createServer((request, response) => {
        response.setHeader('Cache-Control', 'no-store')
        response.setHeader('Referrer-Policy', 'no-referrer')
        response.setHeader('Content-Security-Policy', "default-src 'none'")
        let url: URL
        try {
          url = new URL(request.url ?? '/', redirectUri)
        } catch {
          response.writeHead(400).end('Invalid request URL')
          return
        }
        if (request.method !== 'GET' || url.pathname !== '/auth/callback') {
          response.writeHead(404).end()
          return
        }
        if (
          !expectedState ||
          url.searchParams.get('state') !== expectedState ||
          (!url.searchParams.has('code') && !url.searchParams.has('error'))
        ) {
          response.writeHead(400).end('Invalid sign-in callback')
          return
        }
        // 任意の Host ヘッダーではなく、待受開始時に決めた URI を使う。
        const callback = new URL(redirectUri!)
        callback.search = url.search
        response.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
        response.end(
          'アプリでサインインを完了しています。このタブを閉じてアプリに戻ってください。',
          () => finish({ url: callback.toString() }),
        )
      })
      server = listener
      try {
        await new Promise<void>((resolve, reject) => {
          listener.once('error', reject)
          listener.listen(0, '127.0.0.1', () => {
            listener.removeListener('error', reject)
            resolve()
          })
        })
        const address = listener.address()
        if (!address || typeof address === 'string')
          throw new Error('コールバックを開始できませんでした')
        redirectUri = `http://127.0.0.1:${address.port}/auth/callback`
        timer = setTimeout(
          () =>
            finish({
              error: new Error('サインインがタイムアウトしました。もう一度お試しください'),
            }),
          timeoutMs,
        )
        return redirectUri
      } catch (error) {
        close()
        throw error
      } finally {
        preparing = false
      }
    },
    /**
     * @param authorizationUrl - TanStack が生成した認証 URL
     * @returns state の一致するコールバック URL。中止・期限切れで reject する。
     */
    async authorize(authorizationUrl: string) {
      const url = new URL(authorizationUrl)
      if (!server || !result || expectedState) throw new Error('サインインを開始し直してください')
      if (
        url.origin !== 'https://auth.openai.com' ||
        url.pathname !== '/api/accounts/authorize' ||
        url.searchParams.get('redirect_uri') !== redirectUri ||
        !url.searchParams.get('state')
      ) {
        cancel()
        throw new Error('ChatGPT の認証 URL が一致しません')
      }
      expectedState = url.searchParams.get('state')!
      const pending = result
      try {
        await openExternal(url.toString())
        const completed = await pending
        if ('error' in completed) throw completed.error
        return completed.url
      } catch (error) {
        cancel()
        throw error
      }
    },
    /** サインイン待機を中止し、一時サーバーを閉じる。 */
    cancel,
  }
}
