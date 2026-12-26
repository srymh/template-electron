import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { NotificationRegion, notify } from '@repo/ui-next/components/notifications'
import type { McpApprovalRequest } from '@your-app-name/api/mcp-server'

import { McpApprovalHost } from './mcp-approval-host'

const api = vi.hoisted(() => {
  const requested = new Set<(request: unknown) => void>()
  const settled = new Set<(event: { id: string }) => void>()
  const autoApproved = new Set<(write: { toolName: string; at: string }) => void>()
  const subscribe =
    <T,>(listeners: Set<(value: T) => void>) =>
    (listener: (value: T) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  return {
    requested,
    settled,
    autoApproved,
    mcpServer: {
      respondApproval: vi.fn(async () => {}),
      on: {
        approvalRequested: subscribe(requested),
        approvalSettled: subscribe(settled),
        autoApproved: subscribe(autoApproved),
      },
    },
  }
})
vi.mock('@your-app-name/api/renderer', () => ({ mcpServer: api.mcpServer }))

const request: McpApprovalRequest = {
  id: 'r1',
  toolName: 'createTodo',
  description: 'Create a todo',
  args: { title: '牛乳を買う' },
  expiresAt: '2026-12-06T00:02:00.000Z',
}

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => {
  act(() => notify.dismiss())
  cleanup()
})

function setup() {
  render(
    <>
      <McpApprovalHost />
      <NotificationRegion />
    </>,
  )
  act(() => {
    for (const listener of api.requested) listener(request)
  })
  return userEvent.setup()
}

describe('外の AI の書き込みの承認', () => {
  it('通知から内容を開き、引数を見て承認する', async () => {
    // Arrange
    const user = setup()

    // Act
    await user.click(await screen.findByRole('button', { name: '内容を見る' }))
    const dialog = await screen.findByRole('dialog', { name: '外の AI の書き込みを承認しますか？' })
    await user.click(screen.getByRole('button', { name: '承認' }))

    // Assert
    expect(dialog.textContent).toContain('createTodo')
    expect(dialog.textContent).toContain('牛乳を買う')
    await waitFor(() =>
      expect(api.mcpServer.respondApproval).toHaveBeenCalledWith({ id: 'r1', approved: true }),
    )
  })

  it('内容を開いたら通知を閉じ、答えるまでは何も送らない', async () => {
    // Arrange
    const user = setup()

    // Act
    await user.click(await screen.findByRole('button', { name: '内容を見る' }))

    // Assert
    await screen.findByRole('dialog', { name: '外の AI の書き込みを承認しますか？' })
    await waitFor(() => expect(screen.queryByText('外の AI が書き込みを求めています')).toBeNull())
    expect(api.mcpServer.respondApproval).not.toHaveBeenCalled()
  })

  it('ダイアログで拒否すると、断ったと答える', async () => {
    // Arrange
    const user = setup()
    await user.click(await screen.findByRole('button', { name: '内容を見る' }))

    // Act
    await user.click(await screen.findByRole('button', { name: '拒否' }))

    // Assert
    await waitFor(() =>
      expect(api.mcpServer.respondApproval).toHaveBeenCalledWith({ id: 'r1', approved: false }),
    )
  })

  it('通知を閉じると、断ったと答える', async () => {
    // Arrange
    const user = setup()

    // Act
    await user.click(await screen.findByRole('button', { name: '通知を閉じる' }))

    // Assert
    await waitFor(() =>
      expect(api.mcpServer.respondApproval).toHaveBeenCalledWith({ id: 'r1', approved: false }),
    )
  })

  it('ログアウト時は承認通知だけをすべて閉じ、再ログイン後に残さない', async () => {
    const view = (loggedIn: boolean) => (
      <>
        {loggedIn && <McpApprovalHost />}
        <NotificationRegion />
      </>
    )
    const { rerender } = render(view(true))
    act(() => {
      notify.info('別の通知')
      for (const listener of api.requested) {
        listener(request)
        listener({ ...request, id: 'r2' })
      }
    })
    expect(await screen.findAllByText('内容を見る')).toHaveLength(2)

    rerender(view(false))
    await waitFor(() => expect(screen.queryByText('内容を見る')).toBeNull())
    rerender(view(true))
    expect(screen.queryByText('内容を見る')).toBeNull()
    expect(screen.getByText('別の通知')).toBeTruthy()
    expect(api.mcpServer.respondApproval).not.toHaveBeenCalled()
  })

  it('答えが出たら（期限切れ・ほかの window）、通知を閉じ、答えは送らない', async () => {
    // Arrange
    setup()
    await screen.findByRole('button', { name: '内容を見る' })

    // Act
    act(() => {
      for (const listener of api.settled) listener({ id: 'r1' })
    })

    // Assert
    await waitFor(() => expect(screen.queryByRole('button', { name: '内容を見る' })).toBeNull())
    expect(api.mcpServer.respondApproval).not.toHaveBeenCalled()
  })
})

describe('自動承認で実行した書き込み', () => {
  it('承認を求めずに実行したら、ツールの名前を通知で知らせる', async () => {
    // Arrange
    render(
      <>
        <McpApprovalHost />
        <NotificationRegion />
      </>,
    )

    // Act
    act(() => {
      for (const listener of api.autoApproved) {
        listener({ toolName: 'createTodo', at: '2026-12-06T00:00:00.000Z' })
      }
    })

    // Assert
    expect(await screen.findByText('外の AI が書き込みました（自動承認）')).toBeTruthy()
    expect(screen.getByText('createTodo')).toBeTruthy()
  })
})
