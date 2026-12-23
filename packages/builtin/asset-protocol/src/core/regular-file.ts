import fs from 'node:fs/promises'
import path from 'node:path'

import { resolvePathInsideRoot } from './path-safety'

/**
 * root 配下の相対パスを、symlink を経由しない通常ファイルの絶対パスに解決する。
 *
 * root より下の各階層を `lstat` で調べ、途中のディレクトリと対象のどちらかが
 * symlink（Windows の junction を含む）なら拒否する。対象はディレクトリ・FIFO・
 * デバイスなどではなく通常ファイルである必要がある。root 自身と root より上の
 * 階層は調べない。
 * @param root - 基点のディレクトリ。存在するディレクトリを渡す
 * @param relativePath - root からの相対パス。区切りは `/` と OS の区切りの両方を受け付ける
 * @returns 通常ファイルの絶対パス。条件を満たさない、または存在しない場合は null
 * @throws root の外へ出る相対パスの場合は reject する
 * @remarks 検査と読み込みの間にファイルを差し替えられる競合は防げない。
 *   読み込み側でも実体パスが root 配下に収まることを確かめる。
 */
export function resolveRegularFileInsideRoot(
  root: string,
  relativePath: string,
): Promise<string | null> {
  return resolveEntryInsideRoot(root, relativePath, 'file')
}

/**
 * root 配下の相対パスを、symlink を経由しないディレクトリの絶対パスに解決する。
 *
 * 検査の仕方は {@link resolveRegularFileInsideRoot} と同じで、対象がディレクトリで
 * あることだけが違う。空のパス（`''` や `.`）は root 自身を指す。
 * @param root - 基点のディレクトリ。存在するディレクトリを渡す
 * @param relativePath - root からの相対パス
 * @returns ディレクトリの絶対パス。条件を満たさない、または存在しない場合は null
 * @throws root の外へ出る相対パスの場合は reject する
 */
export function resolveDirectoryInsideRoot(
  root: string,
  relativePath: string,
): Promise<string | null> {
  return resolveEntryInsideRoot(root, relativePath, 'directory')
}

async function resolveEntryInsideRoot(
  root: string,
  relativePath: string,
  kind: 'file' | 'directory',
): Promise<string | null> {
  const rootPath = path.resolve(root)
  const targetPath = resolvePathInsideRoot(rootPath, relativePath)
  const relative = path.relative(rootPath, targetPath)
  if (relative === '') return kind === 'directory' ? rootPath : null
  const segments = relative.split(path.sep)

  // root から一階層ずつ下り、symlink を辿る前に止める。
  let currentPath = rootPath
  for (const [index, segment] of segments.entries()) {
    currentPath = path.join(currentPath, segment)
    let stats: Awaited<ReturnType<typeof fs.lstat>>
    try {
      stats = await fs.lstat(currentPath)
    } catch {
      return null
    }

    if (stats.isSymbolicLink()) return null
    const isLast = index === segments.length - 1
    const ok = isLast && kind === 'file' ? stats.isFile() : stats.isDirectory()
    if (!ok) return null
  }

  return targetPath
}
