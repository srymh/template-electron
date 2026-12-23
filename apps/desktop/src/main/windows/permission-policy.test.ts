import type { Session } from 'electron'

import { expect, it, vi } from 'vitest'

import { applyPermissionPolicy, shouldGrantPermission } from './permission-policy'

const devPolicy = { allowedDevOrigin: 'http://localhost:5173', rendererRootUrl: null }
const filePolicy = { allowedDevOrigin: null, rendererRootUrl: 'file:///Applications/App/dist/' }

it.each([
  { label: '開発時のアプリの画面', url: 'http://localhost:5173/#/todo', policy: devPolicy },
  {
    label: '本番のアプリの画面',
    url: 'file:///Applications/App/dist/index.html',
    policy: filePolicy,
  },
  { label: '本番の画面の origin', url: 'file:///', policy: filePolicy },
  { label: 'PDF ビューアー', url: 'chrome-extension://viewer/index.html', policy: filePolicy },
  { label: 'DevTools', url: 'devtools://devtools/bundled/inspector.html', policy: devPolicy },
])('$label には権限を認める', ({ url, policy }) => {
  // Act & Assert
  expect(shouldGrantPermission(url, policy)).toBe(true)
})

it.each([
  { label: '外部サイト', url: 'https://example.com/', policy: filePolicy },
  { label: '別のポート', url: 'http://localhost:5174/', policy: devPolicy },
  {
    label: 'dev server に似せた host',
    url: 'http://localhost:5173.example.com/',
    policy: devPolicy,
  },
  { label: 'アプリの外のファイル', url: 'file:///tmp/page.html', policy: filePolicy },
  { label: '開発時のファイル', url: 'file:///', policy: devPolicy },
  { label: '利用者のファイルの配信', url: 'app-asset://user-dir/page.html', policy: filePolicy },
  { label: 'origin のない要求元', url: 'null', policy: filePolicy },
  { label: '空の要求元', url: '', policy: devPolicy },
  {
    label: '画面の場所が決まっていない場合',
    url: 'file:///',
    policy: { allowedDevOrigin: null, rendererRootUrl: null },
  },
])('$label には権限を認めない', ({ url, policy }) => {
  // Act & Assert
  expect(shouldGrantPermission(url, policy)).toBe(false)
})

it('session の権限の要求と確認の両方に同じ判定を使う', () => {
  // Arrange
  const setPermissionRequestHandler = vi.fn<Session['setPermissionRequestHandler']>()
  const setPermissionCheckHandler = vi.fn<Session['setPermissionCheckHandler']>()
  applyPermissionPolicy({ setPermissionRequestHandler, setPermissionCheckHandler }, devPolicy)
  const onRequest = setPermissionRequestHandler.mock.calls[0]![0]!
  const onCheck = setPermissionCheckHandler.mock.calls[0]![0]!
  const callback = vi.fn()

  // Act
  for (const requestingUrl of ['https://example.com/', 'http://localhost:5173/']) {
    onRequest(null as never, 'notifications', callback, { requestingUrl, isMainFrame: false })
  }
  const checks = ['https://example.com', 'http://localhost:5173'].map((origin) =>
    onCheck(null, 'notifications', origin, { isMainFrame: false }),
  )

  // Assert
  expect(callback.mock.calls).toEqual([[false], [true]])
  expect(checks).toEqual([false, true])
})
