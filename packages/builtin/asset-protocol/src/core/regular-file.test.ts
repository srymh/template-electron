import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { resolveDirectoryInsideRoot, resolveRegularFileInsideRoot } from './regular-file'

let root: string
let outside: string

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'app-asset-regular-file-'))
  outside = await fs.mkdtemp(path.join(os.tmpdir(), 'app-asset-regular-file-outside-'))
  await fs.mkdir(path.join(root, 'images'))
  await fs.writeFile(path.join(root, 'images', 'a.png'), new Uint8Array([1]))
  await fs.writeFile(path.join(outside, 'b.png'), new Uint8Array([2]))
})

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
  await fs.rm(outside, { recursive: true, force: true })
})

describe('resolveRegularFileInsideRoot', () => {
  it('root 配下の通常ファイルは絶対パスに解決する', async () => {
    // Act
    const filePath = await resolveRegularFileInsideRoot(root, 'images/a.png')

    // Assert
    expect(filePath).toBe(path.join(path.resolve(root), 'images', 'a.png'))
  })

  it('対象が root 内を指す symlink なら null を返す', async () => {
    // Arrange
    await fs.symlink(path.join(root, 'images', 'a.png'), path.join(root, 'link.png'))

    // Act
    const filePath = await resolveRegularFileInsideRoot(root, 'link.png')

    // Assert
    expect(filePath).toBeNull()
  })

  it('途中のディレクトリが symlink なら null を返す', async () => {
    // Arrange
    await fs.symlink(outside, path.join(root, 'linked-dir'), 'dir')

    // Act
    const filePath = await resolveRegularFileInsideRoot(root, 'linked-dir/b.png')

    // Assert
    expect(filePath).toBeNull()
  })

  it('対象がディレクトリなら null を返す', async () => {
    // Act
    const filePath = await resolveRegularFileInsideRoot(root, 'images')

    // Assert
    expect(filePath).toBeNull()
  })

  it('対象が存在しなければ null を返す', async () => {
    // Act
    const filePath = await resolveRegularFileInsideRoot(root, 'images/missing.png')

    // Assert
    expect(filePath).toBeNull()
  })

  it('root の外へ出る相対パスは throw する', async () => {
    // Act & Assert
    await expect(resolveRegularFileInsideRoot(root, '../escape.png')).rejects.toThrow(
      'Asset path escapes root',
    )
  })
})

describe('resolveDirectoryInsideRoot', () => {
  it('root 配下のディレクトリは絶対パスに解決する', async () => {
    // Act
    const dirPath = await resolveDirectoryInsideRoot(root, 'images')

    // Assert
    expect(dirPath).toBe(path.join(path.resolve(root), 'images'))
  })

  it('空のパスは root 自身を返す', async () => {
    // Act
    const dirPath = await resolveDirectoryInsideRoot(root, '')

    // Assert
    expect(dirPath).toBe(path.resolve(root))
  })

  it('symlink のディレクトリは null を返す', async () => {
    // Arrange
    await fs.symlink(outside, path.join(root, 'linked-dir'), 'dir')

    // Act
    const dirPath = await resolveDirectoryInsideRoot(root, 'linked-dir')

    // Assert
    expect(dirPath).toBeNull()
  })

  it('対象がファイルなら null を返す', async () => {
    // Act
    const dirPath = await resolveDirectoryInsideRoot(root, 'images/a.png')

    // Assert
    expect(dirPath).toBeNull()
  })

  it('root の外へ出る相対パスは throw する', async () => {
    // Act & Assert
    await expect(resolveDirectoryInsideRoot(root, '..')).rejects.toThrow('Asset path escapes root')
  })
})
