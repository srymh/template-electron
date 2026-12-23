import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'

import { LoginForm } from './login-form'

const agent = createAgent()

afterEach(cleanup)

const username = () => screen.getByLabelText<HTMLInputElement>('Username')
const password = () => screen.getByLabelText<HTMLInputElement>('Password')
const submit = () => screen.getByRole('button')

it('入力したユーザー名とパスワードでログインする', async () => {
  const onLogin = vi.fn(async () => {})
  render(<LoginForm onLogin={onLogin} />)

  expect(username().value).toBe('demo')
  expect(password().type).toBe('password')
  fireEvent.input(username(), { target: { value: 'hanako' } })
  fireEvent.input(password(), { target: { value: 'test-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))

  await waitFor(() => expect(onLogin).toHaveBeenCalledExactlyOnceWith('hanako', 'test-password'))
})

it('ユーザー名が空なら送信せず、理由を入力欄に結び付けて示す', async () => {
  const onLogin = vi.fn(async () => {})
  render(<LoginForm onLogin={onLogin} />)

  fireEvent.input(username(), { target: { value: '' } })
  fireEvent.click(submit())

  const message = await screen.findByText('Username を入力してください')
  expect(username().getAttribute('aria-describedby')).toContain(message.id)
  expect(username().getAttribute('aria-invalid')).toBe('true')
  expect(onLogin).not.toHaveBeenCalled()
})

it('ログイン中は二重に送信せず、失敗したら理由を示して再び送信できる', async () => {
  let reject!: (reason: Error) => void
  const onLogin = vi.fn(() => new Promise<void>((_, r) => (reject = r)))
  render(<LoginForm onLogin={onLogin} />)

  submit().focus()
  fireEvent.click(submit())
  await screen.findByRole('button', { name: 'Signing in...' })
  expect(submit().getAttribute('aria-disabled')).toBe('true')
  expect(document.activeElement).toBe(submit())
  fireEvent.click(submit())
  expect(onLogin).toHaveBeenCalledTimes(1)

  reject(new Error('invalid'))
  expect((await screen.findByRole('alert')).textContent).toBe('ログインに失敗しました')
  expect(submit().textContent).toBe('Sign In')
  expect(submit().hasAttribute('aria-disabled')).toBe(false)
})

it('エージェントが、名前で入力欄とボタンを見つけて操作できる', async () => {
  const onLogin = vi.fn(async () => {})
  render(<LoginForm onLogin={onLogin} />)

  const entries = agent.snapshot().filter((entry) => !entry.offPage)
  expect(entries.filter((entry) => !entry.label)).toEqual([])
  expect(entries.map((entry) => entry.label)).toEqual(
    expect.arrayContaining(['Username', 'Password', 'Sign In']),
  )

  const result = await agent.act({
    steps: [
      { ref: 'Username', action: 'setValue', args: ['taro'] },
      { ref: 'Password', action: 'setValue', args: ['test-password'] },
      { ref: 'Sign In', action: 'press' },
    ],
  })
  expect(result.ok, result.error?.message).toBe(true)
  await waitFor(() => expect(onLogin).toHaveBeenCalledWith('taro', 'test-password'))
  expect(JSON.stringify(agent.snapshot())).not.toContain('test-password')
})
