import { useEffect, useRef, useState } from 'react'

import { completeChatGptSignIn, startChatGptSignIn } from '@tanstack/ai-openai/siwc'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Button } from '@repo/ui-next/components/button'
import { Card } from '@repo/ui-next/components/card'
import { CollapsibleSection } from '@repo/ui-next/components/collapsible-section'
import { aiChat } from '@your-app-name/api/renderer'

const statusKey = ['chatgpt-status']

/** 既定ブラウザーでの ChatGPT サインインと、このアプリの接続解除。 */
export function ChatGptSettings({ onConnected }: { onConnected?: () => void }) {
  const client = useQueryClient()
  const mounted = useRef(false)
  const attempt = useRef<AbortController | null>(null)
  const status = useQuery({
    queryKey: statusKey,
    queryFn: () => aiChat.chatGpt.getStatus(),
    retry: false,
  })
  const [feedback, show] = useState<{ tone: 'error' | 'success'; text: string } | null>(null)
  const report = {
    onMutate: () => show(null),
    onError: (error: Error) => {
      if (mounted.current) show({ tone: 'error', text: error.message })
    },
  }
  const signIn = useMutation({
    ...report,
    mutationFn: async () => {
      const controller = new AbortController()
      attempt.current = controller
      const redirectUri = await aiChat.chatGpt.prepare()
      controller.signal.throwIfAborted()
      if (redirectUri === null) return
      try {
        let authorizationUrl = ''
        await startChatGptSignIn({
          agentName: 'Your App Name',
          redirectUri,
          navigate: (url) => {
            authorizationUrl = url
          },
        })
        const url = await aiChat.chatGpt.authorize(authorizationUrl)
        const completed = await completeChatGptSignIn({
          url,
          fetchImpl: (input, init) => fetch(input, { ...init, signal: controller.signal }),
        })
        controller.signal.throwIfAborted()
        if (!completed) throw new Error('ChatGPT のサインインを完了できませんでした')
        await aiChat.chatGpt.save(completed)
      } finally {
        await aiChat.chatGpt.cancel()
      }
    },
    onSuccess: () => {
      if (mounted.current) onConnected?.()
    },
    onSettled: async (_, error) => {
      await client.invalidateQueries({ queryKey: statusKey })
      if (
        !error &&
        mounted.current &&
        client.getQueryData<typeof status.data>(statusKey)?.connected
      )
        show({ tone: 'success', text: 'ChatGPT に接続しました。チャットで利用できます。' })
    },
  })
  const disconnect = useMutation({
    ...report,
    mutationFn: () => aiChat.chatGpt.disconnect(),
    onSuccess: () => client.invalidateQueries({ queryKey: statusKey }),
  })
  const cancel = useMutation({
    ...report,
    mutationFn: () => {
      attempt.current?.abort(new Error('ChatGPT のサインインを中止しました'))
      return aiChat.chatGpt.cancel()
    },
  })
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (!attempt.current) return
      attempt.current.abort()
      void aiChat.chatGpt.cancel().catch(() => {})
    }
  }, [])
  return (
    <Card
      title="ChatGPT"
      description="ご自身の ChatGPT プランで、AI チャット（GPT-6 Luna）を利用するための接続"
    >
      <p>
        ボタンを押すと、macOS
        では接続情報の保存・読込のためにキーチェーンの確認が出ることがあります。拒否しても、この起動中だけ接続して利用できます。
      </p>

      <CollapsibleSection title="接続の手順と利用条件">
        <div className="space-y-3">
          <p>
            API キーの入力は不要です。利用できるモデル・上限・条件は、ご自身の ChatGPT プランと
            OpenAI の案内に従います。
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              「Sign in with ChatGPT」を押すと、既定のブラウザーで OpenAI
              の認証画面が開きます。表示先が auth.openai.com
              であることを確認し、サインインして接続を許可してください。
            </li>
            <li>
              完了すると「接続済み」になります。サイドバーの「AIチャット」を開くと、モデルが GPT-6
              Luna に切り替わっています。
            </li>
          </ol>
          <p>
            接続するだけでは会話を送信しません。GPT-6 Luna
            を選んで送信すると、会話や添付など、応答の生成に必要な情報が OpenAI
            に送られます。接続情報は、この端末で暗号化して保存するか、アプリの起動中だけ保持します。
          </p>
          <p>
            接続の解除は、このアプリの接続情報を消去します。ChatGPT の契約の解約や、OpenAI
            側の認可の取り消しは行いません。
          </p>
        </div>
      </CollapsibleSection>

      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-medium">
            {status.isPending
              ? '接続状態を確認中…'
              : status.data?.connected
                ? '接続済み'
                : '未接続'}
          </div>
          <div className="text-muted-foreground text-sm">
            接続後、チャットのモデル選択で GPT-6 Luna を選べます
          </div>
        </div>
        {signIn.isPending ? (
          <Button variant="outline" onClick={() => cancel.mutate()}>
            サインインを中止
          </Button>
        ) : status.data?.connected ? (
          <Button
            variant="outline"
            disabled={disconnect.isPending}
            onClick={() => disconnect.mutate()}
          >
            ChatGPT の接続を解除
          </Button>
        ) : (
          <Button
            disabled={status.isPending || Boolean(status.error)}
            onClick={() => signIn.mutate()}
          >
            Sign in with ChatGPT
          </Button>
        )}
      </div>

      {status.data?.persistent === false && (
        <p role="status">
          この環境では接続を保存できないため、この起動中だけ利用します。アプリを終了したら、もう一度サインインしてください。
        </p>
      )}
      {signIn.isPending && (
        <p role="status">ブラウザーでサインインしてください。完了するとアプリに接続されます。</p>
      )}
      {feedback && (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={feedback.tone === 'error' ? 'text-destructive' : undefined}
        >
          {feedback.text}
        </p>
      )}
      {status.error && (
        <p role="alert" className="text-destructive">
          {status.error.message}
        </p>
      )}
    </Card>
  )
}
