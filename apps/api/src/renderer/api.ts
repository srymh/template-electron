import type { ElectronApi } from '../api'

export type Api = ElectronApi
export type AiChatApi = Api['aiChat']
export type AuthApi = Api['auth']
export type FsApi = Api['fs']
export type ThemeApi = Api['theme']
export type WebApi = Api['web']
export type SecretApi = Api['secret']
export type TodoApi = Api['todo']
export type McpServerApi = Api['mcpServer']
export type StorageDemoApi = Api['storageDemo']

type BrowserWindowWithApi = Window & {
  api?: ElectronApi
}

let mockUser: { username: string } | null = null

function getElectronApi(windowObject: BrowserWindowWithApi): ElectronApi | null {
  return windowObject.api ?? null
}

const api: Api = (() => {
  const electronApi = getElectronApi(window)
  if (electronApi) {
    return electronApi
  }

  const notAvailable = (name: string, events?: object) =>
    new Proxy(
      {},
      {
        get(_, key) {
          if (key === 'on' && events) return events
          throw new Error(`[api] '${name}' は Electron 環境でのみ利用可能です。`)
        },
        apply() {
          throw new Error(`[api] '${name}' は Electron 環境でのみ利用可能です。`)
        },
      },
    ) as unknown

  const theme: {
    theme: Awaited<ReturnType<ThemeApi['getTheme']>>
    accentColor: string
  } & ThemeApi = {
    theme: 'light',
    accentColor: 'ff88ff',
    setTheme({ theme: value }) {
      this.theme = value
      return Promise.resolve()
    },
    getTheme() {
      return Promise.resolve(this.theme)
    },
    getAccentColor() {
      return Promise.resolve(this.accentColor)
    },
    on: {
      updated: () => () => {},
      accentColorChanged: () => () => {},
    },
  }

  // 画面の枠から常に購読・参照するので、購読だけは失敗させない
  const mcpServer = new Proxy({} as McpServerApi, {
    get: (_, name) =>
      name === 'on'
        ? {
            statusChanged: () => () => {},
            approvalRequested: () => () => {},
            approvalSettled: () => () => {},
            autoApproved: () => () => {},
          }
        : () => Promise.reject(new Error("[api] 'mcpServer' は Electron 環境でのみ利用可能です。")),
  })

  // Mock implementation for non-Electron environments
  return {
    aiChat: notAvailable('aiChat') as AiChatApi,
    auth: {
      getStatus: async () =>
        Promise.resolve({
          isAuthenticated: Boolean(mockUser),
          user: mockUser,
        }),
      login: async (username: string, _password: string) => {
        mockUser = { username }
        return {
          isAuthenticated: true,
          user: mockUser,
        }
      },
      logout: async () => {
        mockUser = null
      },
    },
    fs: notAvailable('fs') as FsApi,
    theme,
    web: notAvailable('web') as WebApi,
    secret: notAvailable('secret') as SecretApi,
    todo: notAvailable('todo', { changed: () => () => {} } satisfies TodoApi['on']) as TodoApi,
    mcpServer,
    storageDemo: notAvailable('storageDemo') as StorageDemoApi,
  }
})()

// export default api
export const { aiChat, auth, fs, theme, web, secret, todo, mcpServer, storageDemo } = api
