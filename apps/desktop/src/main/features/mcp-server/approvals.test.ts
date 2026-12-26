import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { McpApprovalRequest } from '@your-app-name/api/mcp-server'

import { createApprovalBroker } from './approvals'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const input = { toolName: 'createTodo', description: 'Create a todo', args: { title: '買う' } }

/** 承認の求めを受け取る画面を 1 つつないだ仲介を作る。 */
function setup() {
  const broker = createApprovalBroker({ timeoutMs: 1000 })
  const requests: McpApprovalRequest[] = []
  const settled: string[] = []
  broker.onRequested((request) => requests.push(request))
  broker.onSettled(({ id }) => settled.push(id))
  return { broker, requests, settled }
}

describe('createApprovalBroker', () => {
  it('承認の求めを画面へ渡し、承認されたら approved で終わる', async () => {
    // Arrange
    const { broker, requests, settled } = setup()

    // Act
    const answer = broker.request(input)
    broker.respond(requests[0]!.id, true)

    // Assert
    await expect(answer).resolves.toBe('approved')
    expect(requests[0]).toMatchObject({ ...input, expiresAt: expect.any(String) })
    expect(settled).toEqual([requests[0]!.id])
  })

  it('断られたら rejected で終わり、後からの答えは無視する', async () => {
    // Arrange
    const { broker, requests, settled } = setup()
    const answer = broker.request(input)

    // Act
    broker.respond(requests[0]!.id, false)
    broker.respond(requests[0]!.id, true)

    // Assert
    await expect(answer).resolves.toBe('rejected')
    expect(settled).toHaveLength(1)
  })

  it('答えが無いまま時間が過ぎたら、timeout で終わり、画面へ知らせる', async () => {
    // Arrange
    const { broker, settled } = setup()
    const answer = broker.request(input)

    // Act
    vi.advanceTimersByTime(1000)

    // Assert
    await expect(answer).resolves.toBe('timeout')
    expect(settled).toHaveLength(1)
  })

  it('承認を出せる画面が無ければ、すぐに unavailable で終わる', async () => {
    // Arrange
    const broker = createApprovalBroker({ timeoutMs: 1000 })

    // Act
    const answer = broker.request(input)

    // Assert
    await expect(answer).resolves.toBe('unavailable')
  })

  it('最後の画面が購読をやめたら、回答の行き先を失った要求を断る', async () => {
    const broker = createApprovalBroker({ timeoutMs: 1000 })
    const requested = vi.fn()
    const first = broker.onRequested(requested)
    const second = broker.onRequested(() => {})
    const settled = vi.fn()
    broker.onSettled(settled)
    const answer = broker.request(input)

    first()
    expect(settled).not.toHaveBeenCalled()
    second()
    expect(settled).toHaveBeenCalledExactlyOnceWith({ id: requested.mock.calls[0]![0].id })
    await expect(answer).resolves.toBe('unavailable')
  })

  it('アプリの終了時には、待っている求めをすべて断る', async () => {
    // Arrange
    const { broker } = setup()
    const answers = [broker.request(input), broker.request(input)]

    // Act
    broker.rejectAll()

    // Assert
    await expect(Promise.all(answers)).resolves.toEqual(['unavailable', 'unavailable'])
  })
})
