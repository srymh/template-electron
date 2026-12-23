import * as React from 'react'

import { Button } from '@repo/ui-next/components/button'
import { Field, FieldError, FieldLabel } from '@repo/ui-next/components/field'
import { Input } from '@repo/ui-next/components/input'

/**
 * ユーザー名とパスワードでログインするフォーム。
 * @param props.onLogin - ログインと、成功後の画面遷移。失敗したら reject する
 */
export function LoginForm({
  onLogin,
}: {
  onLogin: (username: string, password: string) => Promise<void>
}) {
  const [username, setUsername] = React.useState('demo')
  const [password, setPassword] = React.useState('')
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  return (
    <form
      className="bg-background w-full max-w-sm space-y-4 rounded-lg border p-6"
      onSubmit={async (e) => {
        e.preventDefault()
        setIsLoading(true)
        setError(null)

        try {
          await onLogin(username, password)
        } catch {
          setError('ログインに失敗しました')
        } finally {
          setIsLoading(false)
        }
      }}
    >
      <div className="space-y-1">
        <h1 className="text-lg font-semibold">Login</h1>
        <p className="text-muted-foreground text-sm">
          オフライン認証: 初回はユーザー作成、その後はパスワード検証（SQLite / Main管理）
        </p>
      </div>

      {error ? (
        <div role="alert" className="text-destructive text-sm">
          {error}
        </div>
      ) : null}

      <Field name="username">
        <FieldLabel>Username</FieldLabel>
        <Input
          autoComplete="username"
          value={username}
          onValueChange={(value) => setUsername(value)}
          required
        />
        <FieldError match="valueMissing">Username を入力してください</FieldError>
      </Field>

      <Field name="password">
        <FieldLabel>Password</FieldLabel>
        <Input
          type="password"
          autoComplete="current-password"
          value={password}
          onValueChange={(value) => setPassword(value)}
        />
      </Field>

      <Button type="submit" className="w-full" disabled={isLoading} focusableWhenDisabled>
        {isLoading ? 'Signing in...' : 'Sign In'}
      </Button>
    </form>
  )
}
