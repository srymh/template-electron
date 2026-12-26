/**
 * MCP の stdio の中継の引数でアプリが起動されたら、アプリを立ち上げずに終わる。
 * 中継は `ELECTRON_RUN_AS_NODE=1` で Node として動かすが、クライアントがその指定を渡さないと、
 * パッケージしたアプリは中継の引数を無視して、アプリそのもの（別のインスタンス）を立ち上げてしまう。
 * main の入口でほかのどの処理よりも先に読み込む。
 */
import { MCP_BRIDGE_FILE_NAME } from './features/mcp-server/bridge-command'

/**
 * 中継の引数で起動されたか。
 * @param argv - 起動の引数（`process.argv`）
 */
export function isBridgeLaunch(argv: readonly string[]): boolean {
  return argv.slice(1).some((arg) => arg.endsWith(MCP_BRIDGE_FILE_NAME))
}

if (isBridgeLaunch(process.argv)) {
  process.stderr.write(
    `[your-app-name] MCP の中継は ELECTRON_RUN_AS_NODE=1 で起動してください。アプリは立ち上げずに終わります。\n`,
  )
  process.exit(1)
}
