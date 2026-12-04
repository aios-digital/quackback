import { ForbiddenError } from '@/lib/shared/errors'
import { needsUsername } from '@/lib/shared/store-account'

/**
 * A store posts and contacts support under a username it chose. Reading and
 * voting stay open. The message is Arabic: only stores can meet it.
 */
export function assertUsernameChosen(
  account: { email?: string | null; name?: string | null } | null | undefined
): void {
  if (!needsUsername(account?.email ?? '', account?.name ?? '')) return
  throw new ForbiddenError(
    'USERNAME_REQUIRED',
    'اختر اسم المستخدم أولاً من قائمة حسابك ← الإعدادات.'
  )
}
