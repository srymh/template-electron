import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'

import { LoginForm } from '@/features/auth/components/login-form'

type LoginSearch = {
  redirect?: string
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: LoginSearch) => ({
    redirect: normalizeRedirectHref(search.redirect),
  }),
  beforeLoad: ({ context, search }) => {
    if (context.auth.isAuthenticated) {
      throw redirect({ href: search.redirect })
    }
  },
  component: LoginRouteComponent,
})

function LoginRouteComponent() {
  const { auth } = Route.useRouteContext()
  const { redirect: redirectTo } = Route.useSearch()
  const router = useRouter()

  return (
    <div className="grid h-full min-h-[calc(100vh-var(--header-height,0px))] place-items-center p-6">
      <LoginForm
        onLogin={async (username, password) => {
          await auth.login(username, password)
          router.history.push(redirectTo)
        }}
      />
    </div>
  )
}

function normalizeRedirectHref(targetHref: unknown): string {
  // まずは文字列であることを確認
  if (typeof targetHref !== 'string') return '/'

  // 空白だけの文字列はルートにリダイレクト
  const trimmed = targetHref.trim()
  if (!trimmed) return '/'

  // 危険なスキームをブロック: javascript: や data: は許可しない
  const lower = trimmed.toLowerCase()
  if (lower.startsWith('javascript:') || lower.startsWith('data:')) return '/'

  // HashHistory でも扱いやすいように許可
  if (trimmed.startsWith('/')) return trimmed
  if (trimmed.startsWith('#/')) return trimmed

  // 完全な href が来ても、同一オリジン/同一ファイルに限定して許可

  // URL パースして、同一オリジンかつ同一ファイルへのリダイレクトのみ許可
  try {
    const current = new URL(window.location.href)
    const target = new URL(trimmed, current)

    if (current.protocol === 'file:') {
      // file:// の場合は「同じ index.html への戻り」だけ許可
      if (target.protocol !== 'file:') return '/'
      // パスが同じでない場合はルートにリダイレクト
      if (target.pathname !== current.pathname) return '/'
      // 同じファイルへのリダイレクトは許可
      return target.href
    }

    // 通常の http(s) の場合は同一オリジンのみ許可
    if (target.origin !== current.origin) return '/'
    // 同一オリジンであれば、パスがどうであれ許可
    return target.href
  } catch {
    // URL パースに失敗した場合は安全のためルートにリダイレクト
    return '/'
  }
}
