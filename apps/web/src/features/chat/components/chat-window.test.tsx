import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { useChatWindowLayout } from '../stores/chat-window-layout'
import { useChatWindow } from './chat-context'
import { ChatHost } from './chat-host'

vi.mock('./chat', () => ({ Chat: () => <textarea aria-label="メッセージ" /> }))
vi.mock('./chat-session-provider', () => ({ ChatSessionRunner: () => null }))

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useChatWindowLayout.setState({ box: null })
  localStorage.clear()
})

function Launcher() {
  const { setOpen } = useChatWindow()
  return <button onClick={() => setOpen(true)}>開く</button>
}

function openWindow() {
  render(
    <ChatHost>
      <Launcher />
    </ChatHost>,
  )
  const launcher = screen.getByRole('button', { name: '開く' })
  launcher.focus()
  fireEvent.click(launcher)
  return { launcher, dialog: screen.getByRole('dialog', { name: 'AIチャット' }) }
}

it('背後の画面を覆わずに右上へ開き、入力欄へフォーカスし、閉じると元へ戻す', () => {
  // Act
  const { launcher, dialog } = openWindow()
  const focused = document.activeElement
  const { left, top, width } = dialog.style
  fireEvent.keyDown(dialog, { key: 'Escape' })
  const openAfterEscape = screen.queryByRole('dialog') !== null
  fireEvent.click(screen.getByRole('button', { name: '閉じる' }))

  // Assert
  expect(dialog.getAttribute('aria-modal')).toBeNull()
  expect(focused?.tagName).toBe('TEXTAREA')
  expect([left, top, width]).toEqual([
    'var(--resize-x, 736px)',
    'var(--resize-y, 8px)',
    'var(--resize-width, 448px)',
  ])
  expect(openAfterEscape).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(launcher)
})

it('キーボードで動かした位置と大きさを保存し、開き直しても使う', () => {
  // Arrange
  const { launcher } = openWindow()

  // Act
  fireEvent.keyDown(screen.getByRole('group', { name: /ウィンドウを移動/u }), {
    key: 'ArrowLeft',
    altKey: true,
  })
  fireEvent.keyDown(screen.getByRole('button', { name: /右下の角/u }), { key: 'ArrowUp' })
  fireEvent.click(screen.getByRole('button', { name: '閉じる' }))
  fireEvent.click(launcher)
  const { left, height } = screen.getByRole('dialog').style

  // Assert
  expect(left).toContain('728px')
  expect(Number(/([\d.]+)px/u.exec(height)?.[1])).toBeLessThan(640)
  expect(localStorage.getItem('your-app-name.chat-window')).toContain('"width"')
})

it('保存した値が壊れていれば、初めの配置で開く', async () => {
  // Arrange
  localStorage.setItem(
    'your-app-name.chat-window',
    JSON.stringify({ state: { box: { x: 5, y: 'a' } }, version: 0 }),
  )
  await useChatWindowLayout.persist.rehydrate()

  // Act
  const { dialog } = openWindow()

  // Assert
  expect(dialog.style.width).toContain('448px')
})
