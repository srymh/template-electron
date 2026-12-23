import fs from 'node:fs'
import util from 'node:util'

/** 開発向けのログの大きさの上限（バイト）。起動時に超えていれば、1 世代だけ残して作り直す。 */
export const LOG_MAX_BYTES = 5 * 1024 * 1024

/**
 * ログが上限を超えていれば、`<path>.1` に移して（前の世代は消して）作り直す。
 * 開発向けのログは消えても困らないので、増え続けないことを優先する。読めない・移せないときは何もしない。
 * @param path - ログのファイル
 * @param maxBytes - 大きさの上限
 */
export function rotateLog(path: string, maxBytes = LOG_MAX_BYTES) {
  try {
    if (fs.statSync(path).size <= maxBytes) return
    fs.renameSync(path, `${path}.1`)
  } catch {
    // まだ無い・移せないときは、そのまま追記する
  }
}

/**
 * 開発向けのログ（`electron/log.txt`）。不具合の調査に使う自由な文で、起動時に大きさを抑える。
 * 消えても困らない内容だけを書く。
 */
export class Logger implements Disposable {
  private ws: fs.WriteStream

  constructor(
    path: string,
    private isDebugMode: boolean,
  ) {
    rotateLog(path)
    const ws = fs.createWriteStream(path, { flags: 'a' })
    ws.on('open', () => {
      this.info('-----------------------------------------------------------------------------')
      this.info(new Date().toLocaleString())
      this.info('                                                               |\\__/,|   (`\\')
      this.info('                                                             _.|o o  |_   ) )')
      this.info('------------------------------------------------------------(((---(((--------')
      this.info(`[Logger] open ${path}`)
    })
    this.ws = ws
  }

  info(...args: any[]) {
    const message = util.format('[INFO]', ...args)
    this.ws.write(message + '\n')
    console.log(...args)
  }

  warn(...args: any[]) {
    const message = util.format('[WARN]', ...args)
    this.ws.write(message + '\n')
    console.warn(...args)
  }

  error(...args: any[]) {
    const message = util.format('[ERROR]', ...args)
    this.ws.write(message + '\n')
    console.error(...args)
  }

  debug(...args: any[]) {
    if (!this.isDebugMode) return
    const message = util.format('[DEBUG]', ...args)
    this.ws.write(message + '\n')
    console.debug(...args)
  }

  dispose() {
    // すでにdestroyされている場合は何もしない
    if (!this.ws.destroyed) {
      this.info(`[Logger] close ${this.ws.path}`)
      this.ws.end()
    }
  }

  [Symbol.dispose]() {
    this.dispose()
  }
}
