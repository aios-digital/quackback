import type { UserId } from '@quackback/ids'
import { db, eq, sql, user } from '@/lib/server/db'
import {
  needsUsername,
  STORE_EMAIL_SUFFIX,
  STORE_PLACEHOLDER_NAME,
} from '@/lib/shared/store-account'

const FIRST_NUMBER = 1001

/**
 * Gives a store that has not chosen a username the next «تاجر N». Returns the
 * name, or null when this account has nothing to claim.
 */
export async function claimStoreName(userId: UserId): Promise<string | null> {
  return db.transaction(async (tx) => {
    // One numbering at a time, so two stores never read the same highest number.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('store-name-serial'))`)
    const [me] = await tx
      .select({ name: user.name, email: user.email })
      .from(user)
      .where(eq(user.id, userId))
    if (!me || !needsUsername(me.email ?? '', me.name)) return null

    const numbered = `^${STORE_PLACEHOLDER_NAME} [0-9]{1,12}$`
    const [top] = await tx
      .select({ number: sql<string | null>`max(substring(${user.name} from '[0-9]+$')::bigint)` })
      .from(user)
      .where(sql`${user.name} ~ ${numbered} and ${user.email} like ${'%' + STORE_EMAIL_SUFFIX}`)
    const next = Math.max(Number(top?.number ?? 0) + 1, FIRST_NUMBER)
    const name = `${STORE_PLACEHOLDER_NAME} ${next}`
    await tx.update(user).set({ name }).where(eq(user.id, userId))
    return name
  })
}
