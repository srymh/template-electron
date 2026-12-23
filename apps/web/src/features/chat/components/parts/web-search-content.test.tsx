import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ToolCallPart } from '@tanstack/ai-client'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { WebSearchContent } from './web-search-content'

const part = {
  type: 'tool-call',
  id: 'search',
  name: 'web_search',
  arguments: '{}',
  state: 'complete',
  metadata: {
    providerExecuted: true,
    sources: [
      { url: 'https://example.com/news', title: '公式のニュース' },
      { url: 'javascript:alert(1)', title: '危険なリンク' },
      { url: 'https://user:password@example.com', title: '資格情報を含むリンク' },
      { url: 'mailto:contact@example.com', title: 'メール' },
    ],
  },
} satisfies ToolCallPart & { metadata: unknown }

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('OpenAI の検索表示', () => {
  it('出典は既定で閉じ、Enter で開いて Space で閉じられる', async () => {
    // Arrange
    const user = userEvent.setup()
    render(<WebSearchContent part={part} />)
    const trigger = screen.getByRole('button', { name: 'Web 検索（OpenAI）' })
    const initiallyExpanded = trigger.getAttribute('aria-expanded')
    const initialSource = screen.queryByRole('button', { name: '公式のニュース' })

    // Act
    trigger.focus()
    await user.keyboard('{Enter}')
    const expandedAfterEnter = trigger.getAttribute('aria-expanded')
    const shownSource = screen.getByRole('button', { name: '公式のニュース' })
    await user.keyboard(' ')

    // Assert
    expect(initiallyExpanded).toBe('false')
    expect(initialSource).toBeNull()
    expect(expandedAfterEnter).toBe('true')
    expect(shownSource).toBeTruthy()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: '公式のニュース' })).toBeNull()
  })

  it('検索と安全な参照先を表示し、キーボードで開いた確認をキャンセルしても外部へ移動しない', async () => {
    // Arrange
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const user = userEvent.setup()
    render(<WebSearchContent part={part} />)
    await user.click(screen.getByRole('button', { name: 'Web 検索（OpenAI）' }))
    const trigger = screen.getByRole('button', { name: '公式のニュース' })

    // Act
    trigger.focus()
    await user.keyboard('{Enter}')
    const shownUrl = await screen.findByText('https://example.com/news')
    await user.click(screen.getByRole('button', { name: 'キャンセル' }))
    await waitFor(() => expect(document.activeElement).toBe(trigger))

    // Assert
    expect(screen.getByRole('region', { name: 'OpenAI の Web 検索' })).toBeTruthy()
    expect(shownUrl.textContent).toBe('https://example.com/news')
    expect(screen.queryByRole('button', { name: '危険なリンク' })).toBeNull()
    expect(screen.queryByRole('button', { name: '資格情報を含むリンク' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'メール' })).toBeNull()
    expect(open).not.toHaveBeenCalled()
  })

  it('参照先が返らなければ推測した出典を表示しない', async () => {
    // Arrange
    const user = userEvent.setup()
    const withoutSources: ToolCallPart = {
      type: 'tool-call',
      id: 'search',
      name: 'web_search',
      arguments: '{}',
      state: 'input-complete',
    }

    // Act
    render(<WebSearchContent part={withoutSources} />)
    await user.click(screen.getByRole('button', { name: 'Web 検索（OpenAI）' }))

    // Assert
    expect(screen.getByText('参照先はまだ返されていません。')).toBeTruthy()
    expect(screen.queryByRole('list', { name: '検索の参照先' })).toBeNull()
  })
})
