/** A store that skips choosing a username gets «تاجر» and the next number. */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createId, type UserId } from '@quackback/ids'
import { eq, user } from '@/lib/server/db'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'

vi.mock('@/lib/server/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))

import { claimStoreName } from '../store-name'

const fixture = await createDbTestFixture({
  probe: async (db) => {
    await db.select({ id: user.id }).from(user).limit(0)
  },
})

async function seed(name: string, email: string): Promise<UserId> {
  const id = createId('user') as UserId
  await testDb.insert(user).values({ id, name, email })
  return id
}
const nameOf = async (id: UserId) =>
  (await testDb.select({ name: user.name }).from(user).where(eq(user.id, id)))[0]?.name

describe.skipIf(!fixture.available)('claimStoreName (real DB, rolled back)', () => {
  beforeEach(fixture.begin)
  afterEach(fixture.rollback)
  afterAll(fixture.close)

  it('numbers stores in order, from 1001', async () => {
    const first = await seed('تاجر', 'store-1@stores.invalid')
    const second = await seed('تاجر', 'store-2@stores.invalid')
    expect(await claimStoreName(first)).toBe('تاجر 1001')
    expect(await claimStoreName(second)).toBe('تاجر 1002')
    expect(await nameOf(second)).toBe('تاجر 1002')
  })

  it('continues after the highest number, and ignores names of other accounts', async () => {
    await seed('تاجر 1500', 'store-3@stores.invalid')
    await seed('تاجر 9000', 'person@example.com')
    const store = await seed('تاجر', 'store-4@stores.invalid')
    expect(await claimStoreName(store)).toBe('تاجر 1501')
  })

  it('leaves a name already chosen, and anyone who is not a store', async () => {
    const named = await seed('abu_ali', 'store-5@stores.invalid')
    const person = await seed('تاجر', 'someone@example.com')
    expect(await claimStoreName(named)).toBeNull()
    expect(await claimStoreName(person)).toBeNull()
    expect(await nameOf(person)).toBe('تاجر')
  })
})
