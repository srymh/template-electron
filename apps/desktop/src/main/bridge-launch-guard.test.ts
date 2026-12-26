import { describe, expect, it } from 'vitest'

import { isBridgeLaunch } from './bridge-launch-guard'

describe('isBridgeLaunch', () => {
  it('中継のスクリプトを引数に持つ起動だけを、中継の起動とみなす', () => {
    // Act
    const bridge = isBridgeLaunch([
      '/App.app/Contents/MacOS/App',
      '/App.app/Contents/Resources/app.asar.unpacked/dist/preload/mcp-bridge.cjs',
      '--config',
      '/data/mcp-server.json',
    ])
    const normal = isBridgeLaunch(['/App.app/Contents/MacOS/App', '--inspect=9229'])

    // Assert
    expect(bridge).toBe(true)
    expect(normal).toBe(false)
  })
})
