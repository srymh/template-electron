import { EventEmitter } from 'node:events'

import { expect, it, vi } from 'vitest'

import { createRegisterIpc } from './createRegisterIpc'

const handlers = vi.hoisted(() => new Map<string, (...args: unknown[]) => unknown>())
vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (...args: unknown[]) => unknown) =>
      handlers.set(channel, handler),
  },
}))

type Add = (listener: (value: string) => void) => () => void

it('何チャンネル購読しても後片付けは window ごとに 1 つだけ付け、閉じたらすべて解除する', () => {
  // Arrange
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const removed: string[] = []
  const entry = (name: string) => ({
    type: 'event' as const,
    addEventListener: () => () => () => void removed.push(name),
  })
  createRegisterIpc<{ first: Add; second: Add }>(() => ({
    first: entry('first'),
    second: entry('second'),
  }))({ getContext: () => null, cache: new WeakMap() })
  const sender = new EventEmitter()

  // Act
  handlers.get('first')!({ sender }, true)
  handlers.get('second')!({ sender }, true)
  const counts = [sender.listenerCount('destroyed'), sender.listenerCount('render-process-gone')]
  sender.emit('destroyed')

  // Assert
  expect(counts).toEqual([1, 1])
  expect(removed).toEqual(['first', 'second'])
})
