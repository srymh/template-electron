import { useEffect, useState } from 'react'

import { useNavigate } from '@tanstack/react-router'
import { ShieldAlertIcon } from 'lucide-react'

import { notify } from '@repo/ui-next/components/notifications'
import { StatusAction, StatusItem } from '@repo/ui-next/components/status-item'
import type { McpAutoApprove } from '@your-app-name/api/mcp-server'

import { useMcpServerMutations, useMcpServerStatus } from '../api/mcp-server'

const MINUTE_MS = 60 * 1000

/**
 * 自動承認の残りの長さ。分単位で切り上げ、読み上げや表示が秒ごとに変わらないようにする。
 * @param now - 今の日時（ミリ秒）
 */
export const describeAutoApproveRemaining = (autoApprove: McpAutoApprove, now: number) => {
  if (autoApprove.until === null) return '自動承認 終了まで'
  const minutes = Math.max(1, Math.ceil((Date.parse(autoApprove.until) - now) / MINUTE_MS))
  return minutes >= 60
    ? `自動承認 残り ${Math.floor(minutes / 60)} 時間${minutes % 60 ? ` ${minutes % 60} 分` : ''}`
    : `自動承認 残り ${minutes} 分`
}

/** 期限まで、今の日時を 15 秒ごとに更新する。期限が変わったら取り直す。期限が無ければ更新しない。 */
function useNowUntil(until: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until === null) return
    // 自動承認を始める前に描いた日時のままだと、残りを長く出してしまう
    const first = setTimeout(() => setNow(Date.now()), 0)
    const timer = setInterval(() => setNow(Date.now()), 15 * 1000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [until])
  return now
}

/**
 * 外の AI の書き込みを自動承認している間だけ、上のバーに出す状態。押すと止められる。
 */
export function McpAutoApproveStatus() {
  const status = useMcpServerStatus()
  const { stopAutoApprove } = useMcpServerMutations()
  const navigate = useNavigate()
  const autoApprove = status.data?.autoApprove ?? null
  const now = useNowUntil(autoApprove?.until ?? null)
  if (!autoApprove) return null
  return (
    <StatusItem
      icon={<ShieldAlertIcon aria-hidden />}
      title="外の AI の書き込みを自動承認中"
      label={describeAutoApproveRemaining(autoApprove, now)}
      description="外の AI（MCP）の書き込みを、承認を求めずに実行しています。止めると、毎回承認に戻ります"
    >
      <StatusAction onAction={() => void navigate({ to: '/settings' })}>MCP の設定</StatusAction>
      <StatusAction
        onAction={() =>
          stopAutoApprove.mutate(undefined, {
            onError: (error) =>
              notify.error('自動承認を止められませんでした', {
                description: error instanceof Error ? error.message : String(error),
              }),
          })
        }
      >
        止める
      </StatusAction>
    </StatusItem>
  )
}
