import { useEffect, useState } from 'react'

import { buttonClass } from '@repo/ui-next/components/button'
import { DialogClose, ModalDialog } from '@repo/ui-next/components/modal-dialog'
import { notify } from '@repo/ui-next/components/notifications'
import type { McpApprovalRequest } from '@your-app-name/api/mcp-server'
import { mcpServer } from '@your-app-name/api/renderer'

/** 承認の求めごとの通知の id。答えが出たら通知を閉じるのに使う。 */
const toastIdOf = (id: string) => `mcp-approval-${id}`

/** 利用者が自分で閉じた（承認しないと決めた）ときの閉じ方。 */
const USER_DISMISS_REASONS = new Set(['close-press', 'swipe', 'escape-key'])

const respond = (id: string, approved: boolean) =>
  void mcpServer.respondApproval({ id, approved }).catch(() => {
    // 期限切れなどで答えられなくても、main が断ったことにする
  })

/**
 * 外の AI（MCP のクライアント）からの書き込みの承認を求める。
 * 求めが来たら操作を求める通知を出し、「内容を見る」で引数を見せるダイアログを開いて、承認か拒否を選んでもらう。
 * 通知を閉じたら断る。答えが無いまま時間が過ぎたら、main が断る。
 * 自動承認の間に承認を求めずに実行した書き込みは、通知で知らせる。
 */
export function McpApprovalHost() {
  const [requests, setRequests] = useState<McpApprovalRequest[]>([])
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    const pending = new Set<string>()
    const stopRequested = mcpServer.on.approvalRequested((request) => {
      pending.add(request.id)
      setRequests((current) => [...current, request])
      notify.warning('外の AI が書き込みを求めています', {
        id: toastIdOf(request.id),
        description: `${request.toolName} · 承認するまで実行しません`,
        duration: Infinity,
        action: {
          label: '内容を見る',
          onAction: () => {
            setOpenId(request.id)
            // 通知がダイアログの変更内容に重なって隠さないよう、開いたら閉じる（答えはダイアログで受ける）
            notify.dismiss(toastIdOf(request.id))
          },
        },
        onDismiss: ({ reason }) => {
          if (USER_DISMISS_REASONS.has(reason)) respond(request.id, false)
        },
      })
    })
    const stopSettled = mcpServer.on.approvalSettled(({ id }) => {
      pending.delete(id)
      setRequests((current) => current.filter((request) => request.id !== id))
      setOpenId((current) => (current === id ? null : current))
      notify.dismiss(toastIdOf(id))
    })
    // 自動承認で実行した書き込みも、その都度知らせる（承認を求めなかったことに気づけるように）
    const stopAutoApproved = mcpServer.on.autoApproved(({ toolName }) => {
      notify.info('外の AI が書き込みました（自動承認）', { description: toolName })
    })
    return () => {
      stopRequested()
      stopSettled()
      stopAutoApproved()
      for (const id of pending) notify.dismiss(toastIdOf(id))
    }
  }, [])

  const request = requests.find((item) => item.id === openId)
  if (!request) return null
  return (
    <ModalDialog
      open
      onOpenChange={(open, details) => {
        if (open) return
        setOpenId(null)
        respond(request.id, details.returnValue === 'approve')
      }}
      title="外の AI の書き込みを承認しますか？"
      description="このマシンの AI のクライアントが、次のツールでアプリのデータに書き込もうとしています。承認するまで実行しません。"
      actions={
        <>
          <DialogClose className={buttonClass({ variant: 'outline' })}>拒否</DialogClose>
          <DialogClose
            value="approve"
            data-agent-confirm="外の AI の書き込みを承認する"
            className={buttonClass()}
          >
            承認
          </DialogClose>
        </>
      }
    >
      <div className="grid min-w-0 gap-1 text-xs/relaxed">
        <div className="font-mono font-medium">{request.toolName}</div>
        <p className="text-muted-foreground">{request.description}</p>
        <pre className="bg-muted max-h-64 overflow-auto rounded-md p-2 font-mono wrap-anywhere whitespace-pre-wrap">
          {JSON.stringify(request.args, null, 2)}
        </pre>
      </div>
    </ModalDialog>
  )
}
