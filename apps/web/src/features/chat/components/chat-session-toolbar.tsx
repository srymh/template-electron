import { PlusIcon, Trash2Icon } from 'lucide-react'

import { Button, buttonClass } from '@repo/ui-next/components/button'
import { ConfirmDialog } from '@repo/ui-next/components/confirm-dialog'
import { SelectField } from '@repo/ui-next/components/select-field'

import { useChatSessionsStore } from './chat-context'

const untitled = '新しい会話'

/**
 * 会話の切り替え・新しい会話・会話を閉じる操作。
 * 会話は保存しないので、閉じた会話は戻せない。
 */
export function ChatSessionToolbar() {
  const sessions = useChatSessionsStore((state) => state.sessions)
  const activeId = useChatSessionsStore((state) => state.activeId)
  const snapshots = useChatSessionsStore((state) => state.snapshots)
  const create = useChatSessionsStore((state) => state.create)
  const select = useChatSessionsStore((state) => state.select)
  const close = useChatSessionsStore((state) => state.close)

  // 新しい会話を上にする
  const options = [...sessions].reverse().map((session) => {
    const snapshot = snapshots[session.id]
    return {
      value: session.id,
      label: snapshot?.title ?? untitled,
      time: new Date(session.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      loading: snapshot?.isLoading ?? false,
    }
  })
  const active = snapshots[activeId]
  const activeTitle = active?.title ?? untitled
  const closeLabel = 'この会話を閉じる'

  return (
    <div role="group" aria-label="会話の操作" className="flex min-w-0 items-center gap-1">
      <SelectField
        label="会話"
        value={activeId}
        onValueChange={select}
        options={options}
        className="w-36"
        align="start"
        renderOption={(option) => {
          const meta = options.find((item) => item.value === option.value)
          return (
            <>
              <span className="max-w-56 min-w-0 flex-1 truncate">{option.label}</span>
              {meta?.loading && <span className="text-primary">生成中</span>}
              <span className="text-muted-foreground">{meta?.time}</span>
            </>
          )
        }}
      />
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={create}
        aria-label="新しい会話を始める"
        title="新しい会話を始める"
      >
        <PlusIcon aria-hidden />
      </Button>
      {active && !active.isEmpty ? (
        <ConfirmDialog
          trigger={<Trash2Icon aria-hidden />}
          triggerLabel={closeLabel}
          triggerClassName={buttonClass({ variant: 'ghost', size: 'icon-sm' })}
          danger
          title="会話を閉じる"
          description={
            <>
              「{activeTitle}」を閉じます。会話は保存されないため、閉じると内容は消えます。
              {active.isLoading && ' 生成中の応答も止まります。'}
              この操作は取り消せません。
            </>
          }
          confirmLabel="閉じて消す"
          agentConfirm={`会話「${activeTitle}」を閉じて内容を消します`}
          onConfirm={() => close(activeId)}
        />
      ) : (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => close(activeId)}
          disabled={sessions.length <= 1}
          aria-label={closeLabel}
          title={closeLabel}
        >
          <Trash2Icon aria-hidden />
        </Button>
      )}
    </div>
  )
}
