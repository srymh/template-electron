import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { TextContent } from './text-content'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('外部リンクは、確認で「アクセス」を選んだときだけ開く', async () => {
  // Arrange
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  render(<TextContent part={{ type: 'text', content: '[資料](https://example.com/docs)' }} />)
  const link = screen.getByRole('button', { name: '資料' })

  // Act
  link.focus()
  const focused = document.activeElement
  fireEvent.click(link)
  fireEvent.click(await screen.findByRole('button', { name: 'キャンセル' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  const callsAfterCancel = open.mock.calls.length
  fireEvent.click(link)
  fireEvent.click(await screen.findByRole('button', { name: 'アクセス' }))

  // Assert
  expect(focused).toBe(link)
  expect(callsAfterCancel).toBe(0)
  expect(open).toHaveBeenCalledExactlyOnceWith(
    'https://example.com/docs',
    '_blank',
    'noopener,noreferrer',
  )
})
