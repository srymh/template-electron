import type { Session } from 'electron'

/** アプリ自身の画面の場所。開発時は dev server の origin、本番は renderer の配置先を使う。 */
export type AppUrlPolicy = {
  allowedDevOrigin: string | null
  rendererRootUrl: string | null
}

/** Electron 自身が開く画面の scheme。PDF ビューアーと DevTools が使う。 */
const INTERNAL_PROTOCOLS = new Set(['chrome-extension:', 'devtools:'])

/**
 * 権限（カメラ・通知・位置情報・全画面・クリップボードなど）を認める要求元かを判定する。
 * アプリ自身の画面と Electron 自身の画面だけを認める。外部サイトのほか、`app-asset:` で配信する
 * 利用者のファイルや、origin を持たない要求元も拒否する。
 * @param url - 要求元の URL または origin
 * @param policy - アプリ自身の画面の場所
 * @returns 認めるなら true。URL として読めなければ false
 */
export function shouldGrantPermission(url: string, policy: AppUrlPolicy): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }

  if (INTERNAL_PROTOCOLS.has(parsed.protocol)) return true
  if (policy.allowedDevOrigin) return parsed.origin === policy.allowedDevOrigin
  if (!policy.rendererRootUrl) return false

  // 権限の確認では、file の要求元が origin（`file:///`）だけで届く
  return parsed.href === 'file:///' || parsed.href.startsWith(policy.rendererRootUrl)
}

/**
 * アプリ以外の画面からの権限の要求と確認を、session 全体で拒否する。
 * Electron は handler がないとすべての要求を認めるため、window を開く前に呼ぶ。
 * @param session - 制限する session
 * @param policy - アプリ自身の画面の場所
 */
export function applyPermissionPolicy(
  session: Pick<Session, 'setPermissionRequestHandler' | 'setPermissionCheckHandler'>,
  policy: AppUrlPolicy,
): void {
  session.setPermissionRequestHandler((_webContents, _permission, callback, details) => {
    callback(shouldGrantPermission(details.requestingUrl, policy))
  })
  session.setPermissionCheckHandler((_webContents, _permission, requestingOrigin) =>
    shouldGrantPermission(requestingOrigin, policy),
  )
}
