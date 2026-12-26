import { expect, it } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'

import { Route } from '@/routes/(app)/todo'

it('ブラウザ単体では ToDo 変更通知の購読で落ちず、Electron 専用の案内を表示する', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const TodoPage = Route.options.component!
  const view = render(
    <QueryClientProvider client={client}>
      <TodoPage />
    </QueryClientProvider>,
  )
  expect(await screen.findByText(/Electron 環境でのみ利用可能です/)).toBeTruthy()
  view.unmount()
})
