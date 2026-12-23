import path from 'node:path'

import { afterEach, beforeEach, expect, it } from 'vitest'

import { resolveMainPaths, resolveStorageRootOverride } from './paths'

beforeEach(() => {
  // 配布時の dataPath 計算に必要な Electron 固有の値を補う。
  Object.defineProperty(process, 'resourcesPath', {
    value: path.resolve('test', 'resources'),
    configurable: true,
  })
})

afterEach(() => {
  Reflect.deleteProperty(process, 'resourcesPath')
})

it.each([
  { label: '開発時', isPackaged: false },
  { label: '配布時', isPackaged: true },
])('$label は注入したホーム以下の共有データとElectron固有データに分ける', ({ isPackaged }) => {
  // Arrange
  const homePath = path.resolve('test', 'home')

  // Act
  const paths = resolveMainPaths({
    isPackaged,
    dirname: path.resolve('test', 'app', 'dist', 'main'),
    homePath,
  })

  // Assert
  expect(paths.appDataPath).toBe(path.join(homePath, '.your-app-name', 'app-data'))
  expect(paths.electronDataPath).toBe(path.join(homePath, '.your-app-name', 'electron'))
})

it('指定した保存先を .your-app-name の代わりに使う', () => {
  // Arrange
  const storageRoot = path.resolve('test', 'isolated-storage')

  // Act
  const paths = resolveMainPaths({
    isPackaged: false,
    dirname: path.resolve('test', 'app', 'dist', 'main'),
    homePath: path.resolve('test', 'home'),
    storageRoot,
  })

  // Assert
  expect(paths.appDataPath).toBe(path.join(storageRoot, 'app-data'))
  expect(paths.electronDataPath).toBe(path.join(storageRoot, 'electron'))
})

it('環境変数の保存先は絶対パスだけを受け付け、未指定・空なら使わない', () => {
  // Arrange
  const absolute = path.resolve('test', 'isolated-storage')

  // Act & Assert
  expect(resolveStorageRootOverride({ YOUR_APP_NAME_STORAGE_ROOT: absolute })).toBe(absolute)
  expect(resolveStorageRootOverride({})).toBeUndefined()
  expect(resolveStorageRootOverride({ YOUR_APP_NAME_STORAGE_ROOT: '  ' })).toBeUndefined()
  expect(() => resolveStorageRootOverride({ YOUR_APP_NAME_STORAGE_ROOT: 'relative/dir' })).toThrow(
    '絶対パス',
  )
})
