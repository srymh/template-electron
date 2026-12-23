import path from 'node:path'

// 参考: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/MIME_types#image_types
const IMAGE_MEDIA_TYPES: Readonly<Record<string, string>> = {
  '.apng': 'image/apng',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

/**
 * ファイルパスの拡張子から画像の media type を求める。大文字・小文字は区別しない。
 * @param filePath - 拡張子を調べるファイルパス。ファイルの中身は読まない
 * @returns 画像の media type。画像として扱う拡張子でなければ null
 */
export function getImageMediaType(filePath: string): string | null {
  return IMAGE_MEDIA_TYPES[path.extname(filePath).toLowerCase()] ?? null
}
