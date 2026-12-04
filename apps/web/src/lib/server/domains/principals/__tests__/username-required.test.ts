/** A store must choose a username before it publishes or contacts support. */
import { describe, expect, it } from 'vitest'
import { assertUsernameChosen } from '../username-required'

const STORE = 'store-42@stores.invalid'

describe('assertUsernameChosen', () => {
  it('refuses a store that still has the placeholder name, or none', () => {
    for (const name of ['تاجر', ' تاجر ', '']) {
      expect(() => assertUsernameChosen({ email: STORE, name })).toThrow('اسم المستخدم')
    }
  })

  it('lets a store with its own username through, and everyone who is not a store', () => {
    expect(() => assertUsernameChosen({ email: STORE, name: 'abu_ali' })).not.toThrow()
    expect(() => assertUsernameChosen({ email: 'a@example.com', name: 'تاجر' })).not.toThrow()
    expect(() => assertUsernameChosen(undefined)).not.toThrow()
  })
})
