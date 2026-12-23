import * as React from 'react'

import { Link, createFileRoute } from '@tanstack/react-router'

import { Button } from '@repo/ui/components/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@repo/ui/components/card'
import { Input } from '@repo/ui/components/input'
import { Label } from '@repo/ui/components/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@repo/ui/components/select'
import { Separator } from '@repo/ui/components/separator'
import { Switch } from '@repo/ui/components/switch'
import { secret } from '@your-app-name/api/renderer'

import { ThemeSwitcher as ModeSwitcher } from '@/components/theme-switcher'
import { useSelectChatModel } from '@/features/chat/components/chat-context'
import { ChatGptSettings } from '@/features/chat/components/chatgpt-settings'
import { McpServerSettings } from '@/features/mcp-server'

export const Route = createFileRoute('/(app)/settings')({
  loader: () => ({ crumb: 'Settings' }),
  component: RouteComponent,
})

const languageOptions = [
  { value: 'ja', label: '日本語' },
  { value: 'en', label: 'English' },
] as const

/** 外観、起動時の動作、アカウントの設定を表示する。 */
function RouteComponent() {
  const { auth } = Route.useRouteContext()
  const selectChatModel = useSelectChatModel()

  const [language, setLanguage] = useLocalStorageState<'ja' | 'en'>('settings.language', 'ja')
  const [restoreOnLaunch, setRestoreOnLaunch] = useLocalStorageState(
    'settings.restoreOnLaunch',
    true,
  )
  const [notifications, setNotifications] = useLocalStorageState('settings.notifications', true)
  const [autoUpdate, setAutoUpdate] = useLocalStorageState('settings.autoUpdate', true)
  const [downloadDir, setDownloadDir] = useLocalStorageState('settings.downloadDir', '')

  return (
    <div className="h-full w-full">
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">設定</h1>
          <p className="text-muted-foreground text-sm">テーマ、見た目、動作に関する基本設定</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>外観</CardTitle>
            <CardDescription>テーマとデザインの切り替え</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="text-sm font-medium">モード</div>
              <ModeSwitcher className="justify-start" />
              <div className="text-muted-foreground text-xs">ライト / ダーク / システム</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>一般</CardTitle>
            <CardDescription>変更は自動的に保存されます</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-medium">言語</div>
                <div className="text-muted-foreground text-sm">
                  表示言語（画面の文言は順次対応）
                </div>
              </div>
              <Select
                items={languageOptions}
                value={language}
                onValueChange={(value) => {
                  if (value !== null) setLanguage(value)
                }}
              >
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="選択" />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {languageOptions.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <SettingSwitchRow
              title="起動時に前回の状態を復元"
              description="最後に開いていた画面/状態を復元します"
              checked={restoreOnLaunch}
              onCheckedChange={setRestoreOnLaunch}
            />

            <Separator />

            <SettingSwitchRow
              title="通知"
              description="重要なイベントをトーストで通知します"
              checked={notifications}
              onCheckedChange={setNotifications}
            />

            <Separator />

            <SettingSwitchRow
              title="自動アップデート"
              description="利用可能な更新を自動的に確認します"
              checked={autoUpdate}
              onCheckedChange={setAutoUpdate}
            />

            <Separator />

            <div className="space-y-2">
              <Label htmlFor="downloadDir">ダウンロード先</Label>
              <Input
                id="downloadDir"
                placeholder="例: C:\\Users\\...\\Downloads"
                value={downloadDir}
                onChange={(e) => setDownloadDir(e.target.value)}
              />
              <div className="text-muted-foreground text-xs">
                ここはUIサンプル（実際のダウンロード処理に接続する想定）
              </div>
            </div>
          </CardContent>
        </Card>

        <McpServerSettings />

        <ChatGptSettings onConnected={() => selectChatModel('chatgpt/gpt-6-luna')} />

        <Card>
          <CardHeader>
            <CardTitle>アカウント</CardTitle>
            <CardDescription>ログイン状態とセッション</CardDescription>
          </CardHeader>

          <CardContent className="space-y-3">
            {auth.isAuthenticated ? (
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-medium">ログイン中</div>
                  <div className="text-muted-foreground text-sm">
                    ユーザー: {auth.user?.username}
                  </div>
                </div>
                <Button variant="outline" onClick={() => auth.logout()}>
                  ログアウト
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-sm font-medium">未ログイン</div>
                  <div className="text-muted-foreground text-sm">
                    ログインしてデモ機能を有効化します
                  </div>
                </div>
                <Button
                  nativeButton={false}
                  render={<Link to="/login" search={{ redirect: '/settings' }} />}
                >
                  ログイン
                </Button>
              </div>
            )}

            <Separator />

            <SetSecretRow />
          </CardContent>
          <CardFooter className="justify-end">
            <div className="text-muted-foreground text-xs">
              認証はSQLite（Main側）で管理されます
            </div>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}

function SettingSwitchRow(props: {
  title: string
  description: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  const { title, description, checked, onCheckedChange } = props

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-muted-foreground text-sm">{description}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

function useLocalStorageState<T>(key: string, defaultValue: T) {
  const storageKey = `template-electron.${key}`

  const [value, setValue] = React.useState<T>(() => {
    if (typeof window === 'undefined') return defaultValue
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (raw == null) return defaultValue
      return JSON.parse(raw) as T
    } catch {
      return defaultValue
    }
  })

  const setAndPersist = React.useCallback(
    (next: T) => {
      setValue(next)
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // ignore
      }
    },
    [storageKey],
  )

  return [value, setAndPersist] as const
}

function SetSecretRow() {
  const [secretValue, setSecretValue] = React.useState('')

  return (
    <div className="space-y-2">
      <Label htmlFor="secret">
        OLLAMA_API_KEY を保存（保存した値を再表示することはできません）
      </Label>
      <Input
        id="secret"
        type="password"
        placeholder="xxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
        value={secretValue}
        onChange={(e) => setSecretValue(e.target.value)}
      />
      <div className="flex justify-end">
        <Button
          onClick={async () => {
            await secret.setSecret({ key: 'OLLAMA_API_KEY', value: secretValue })
            setSecretValue('')
          }}
          disabled={!secretValue.trim()}
        >
          保存
        </Button>
      </div>
    </div>
  )
}
