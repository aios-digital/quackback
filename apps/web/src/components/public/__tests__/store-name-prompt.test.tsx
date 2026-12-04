// @vitest-environment happy-dom
/** A store signed in with the placeholder name is asked once what to call it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { IntlProvider } from 'react-intl'

const saved = vi.fn(async (_input: unknown) => ({}))
const invalidate = vi.fn()
const claimed = vi.fn(async () => ({}))
vi.mock('@/lib/server/functions/user', () => ({
  updateProfileNameFn: (input: unknown) => saved(input),
  claimStoreNameFn: () => claimed(),
}))
vi.mock('@tanstack/react-router', () => ({ useRouter: () => ({ invalidate }) }))

import { StoreNamePrompt } from '../store-name-prompt'

const STORE = 'store-42@stores.invalid'
const show = (name: string, email: string) =>
  render(
    <IntlProvider locale="en">
      <StoreNamePrompt name={name} email={email} />
    </IntlProvider>
  )

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(cleanup)

describe('StoreNamePrompt', () => {
  it('asks a store that still has the placeholder name', async () => {
    show('تاجر', STORE)
    expect(await screen.findByRole('dialog')).toBeTruthy()
  })

  it('stays away from a store with its own name, and from anyone else', () => {
    show('متجر الأناقة', STORE)
    show('تاجر', 'someone@example.com')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers only Save and Later, with no corner button over the title', async () => {
    show('تاجر', STORE)
    await screen.findByRole('dialog')
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Later', 'Save'])
  })

  it('saves the trimmed name and refreshes', async () => {
    show('تاجر', STORE)
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: '  متجر الأناقة ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(saved).toHaveBeenCalledWith({ data: { name: 'متجر الأناقة' } })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not save a name that is too short', async () => {
    show('تاجر', STORE)
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: ' a ' } })
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('asks the server to number a skipping store', async () => {
    show('تاجر', STORE)
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }))
    await waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(claimed).toHaveBeenCalledTimes(1)
    expect(saved).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('closes even if numbering fails, to ask again next visit', async () => {
    claimed.mockRejectedValueOnce(new Error('offline'))
    show('تاجر', STORE)
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('keeps the dialog open and says so when saving fails', async () => {
    saved.mockRejectedValueOnce(new Error('offline'))
    show('تاجر', STORE)
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'متجري' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})
