import { useEffect } from 'react'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { McpAutoApproveMinutes, McpServerStatus } from '@your-app-name/api/mcp-server'
import { mcpServer } from '@your-app-name/api/renderer'

/** MCP サーバーの状態を識別するキー。 */
export const mcpServerQueryKeys = {
  status: ['mcp-server', 'status'] as const,
}

/**
 * MCP サーバーの状態を読み、main からの変更（ほかの window での切り替えを含む）で置き換える。
 */
export function useMcpServerStatus() {
  const queryClient = useQueryClient()
  useEffect(
    () =>
      mcpServer.on.statusChanged((status) =>
        queryClient.setQueryData(mcpServerQueryKeys.status, status),
      ),
    [queryClient],
  )
  return useQuery({ queryKey: mcpServerQueryKeys.status, queryFn: () => mcpServer.getStatus() })
}

/** MCP サーバーの切り替え、トークンの失効と発行、有効期限の変更、書き込みの自動承認。結果の状態で置き換える。 */
export function useMcpServerMutations() {
  const queryClient = useQueryClient()
  const onSuccess = (status: McpServerStatus) =>
    queryClient.setQueryData(mcpServerQueryKeys.status, status)
  return {
    setEnabled: useMutation({
      mutationFn: (enabled: boolean) => mcpServer.setEnabled({ enabled }),
      onSuccess,
    }),
    regenerateToken: useMutation({ mutationFn: () => mcpServer.regenerateToken(), onSuccess }),
    setTokenLifetime: useMutation({
      mutationFn: (days: number | null) => mcpServer.setTokenLifetime({ days }),
      onSuccess,
    }),
    startAutoApprove: useMutation({
      mutationFn: (minutes: McpAutoApproveMinutes) => mcpServer.startAutoApprove({ minutes }),
      onSuccess,
    }),
    stopAutoApprove: useMutation({ mutationFn: () => mcpServer.stopAutoApprove(), onSuccess }),
  }
}
