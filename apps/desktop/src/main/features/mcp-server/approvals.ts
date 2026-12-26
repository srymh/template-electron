import { randomUUID } from 'node:crypto'

import type { McpApprovalRequest } from '@your-app-name/api/mcp-server'

/** 答えを待つ時間。過ぎたら断る。 */
export const MCP_APPROVAL_TIMEOUT_MS = 2 * 60 * 1000

type Listener<T> = (value: T) => void

/**
 * 承認の求めの終わり方。
 * - `approved` / `rejected`: 利用者が答えた
 * - `timeout`: 答えが無いまま時間が過ぎた
 * - `unavailable`: 求めを受け取る画面が無かった・アプリを終了した
 */
export type ApprovalDecision = 'approved' | 'rejected' | 'timeout' | 'unavailable'

/**
 * 外の AI からの書き込みの承認を、アプリの画面に求めて答えを待つ。
 * 求めを受け取る画面が無いとき・断られたとき・時間が過ぎたときは、承認以外の終わり方で終わる。
 * @param options.timeoutMs - 答えを待つ時間
 */
export function createApprovalBroker({ timeoutMs = MCP_APPROVAL_TIMEOUT_MS } = {}) {
  const pending = new Map<
    string,
    { resolve: (decision: ApprovalDecision) => void; timer: NodeJS.Timeout }
  >()
  const requested = new Set<Listener<McpApprovalRequest>>()
  const settled = new Set<Listener<{ id: string }>>()

  const emit = <T>(listeners: Set<Listener<T>>, value: T) => {
    for (const listener of listeners) {
      try {
        listener(value)
      } catch {
        // 知らせられなかった画面があっても、ほかの画面には知らせる
      }
    }
  }

  const settle = (id: string, decision: ApprovalDecision) => {
    const entry = pending.get(id)
    if (!entry) return
    clearTimeout(entry.timer)
    pending.delete(id)
    entry.resolve(decision)
    emit(settled, { id })
  }

  const rejectAll = () => {
    for (const id of pending.keys()) settle(id, 'unavailable')
  }

  return {
    /** 承認を求めて、答えを待つ。 */
    request: (input: Omit<McpApprovalRequest, 'id' | 'expiresAt'>): Promise<ApprovalDecision> => {
      if (requested.size === 0) return Promise.resolve('unavailable')
      const id = randomUUID()
      const request: McpApprovalRequest = {
        ...input,
        id,
        expiresAt: new Date(Date.now() + timeoutMs).toISOString(),
      }
      return new Promise<ApprovalDecision>((resolve) => {
        const timer = setTimeout(() => settle(id, 'timeout'), timeoutMs)
        pending.set(id, { resolve, timer })
        emit(requested, request)
      })
    },
    /** 画面からの答え。答え済み・期限切れの求めには何もしない。 */
    respond: (id: string, approved: boolean) => settle(id, approved ? 'approved' : 'rejected'),
    onRequested: (listener: Listener<McpApprovalRequest>) => {
      requested.add(listener)
      return () => {
        if (requested.delete(listener) && requested.size === 0) rejectAll()
      }
    },
    onSettled: (listener: Listener<{ id: string }>) => {
      settled.add(listener)
      return () => {
        settled.delete(listener)
      }
    },
    rejectAll,
  }
}

export type ApprovalBroker = ReturnType<typeof createApprovalBroker>
