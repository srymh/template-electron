import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { resolveBridgeCommand } from './bridge-command'

describe('resolveBridgeCommand', () => {
  it('macOS では /usr/bin/env で Node として動かす指定を起動のコマンドに含め、preload の隣の中継に設定ファイルを渡す', () => {
    // Arrange
    const root = path.join(path.sep, 'repo', 'apps', 'desktop')

    // Act
    const command = resolveBridgeCommand({
      execPath: '/electron',
      preloadPath: path.join(root, 'dist', 'preload', 'index.cjs'),
      settingsPath: '/data/electron/mcp-server.json',
      platform: 'darwin',
    })

    // Assert
    expect(command).toEqual({
      command: '/usr/bin/env',
      args: [
        'ELECTRON_RUN_AS_NODE=1',
        '/electron',
        path.join(root, 'dist', 'preload', 'mcp-bridge.cjs'),
        '--config',
        '/data/electron/mcp-server.json',
      ],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    })
  })

  it('Windows では実行ファイルを直接起動し、env で Node として動かす', () => {
    // Act
    const command = resolveBridgeCommand({
      execPath: 'C:\\App\\YourAppName.exe',
      preloadPath: 'C:\\App\\resources\\app\\dist\\preload\\index.cjs',
      settingsPath: 'C:\\data\\mcp-server.json',
      platform: 'win32',
    })

    // Assert
    expect(command.command).toBe('C:\\App\\YourAppName.exe')
    expect(command.args.slice(1)).toEqual(['--config', 'C:\\data\\mcp-server.json'])
    expect(command.env).toEqual({ ELECTRON_RUN_AS_NODE: '1' })
  })

  it('パッケージしたアプリでは、asar の外に出した中継を指す', () => {
    // Arrange
    const resources = path.join(path.sep, 'App.app', 'Contents', 'Resources')

    // Act
    const { args } = resolveBridgeCommand({
      execPath: '/App.app/Contents/MacOS/App',
      preloadPath: path.join(resources, 'app.asar', 'dist', 'preload', 'index.cjs'),
      settingsPath: '/data/mcp-server.json',
      platform: 'darwin',
    })

    // Assert
    expect(args[2]).toBe(
      path.join(resources, 'app.asar.unpacked', 'dist', 'preload', 'mcp-bridge.cjs'),
    )
  })
})
