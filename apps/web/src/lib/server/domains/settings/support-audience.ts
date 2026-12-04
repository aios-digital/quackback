/**
 * Whether one person may use support, asked by principal id. The send paths
 * check the same limit against their actor (policy/conversation.ts); this is for
 * the surfaces and paths that only know who is asking.
 */
import type { PrincipalId, SegmentId } from '@quackback/ids'
import { db, eq, principal } from '@/lib/server/db'
import { isTeamMember } from '@/lib/shared/roles'

export async function isInSupportAudienceFor(
  principalId: PrincipalId | null | undefined
): Promise<boolean> {
  const { getSupportSegmentIds } = await import('./settings.support')
  const allowed = await getSupportSegmentIds(principalId)
  if (allowed.length === 0) return true
  if (!principalId) return false
  const row = await db.query.principal.findFirst({
    where: eq(principal.id, principalId),
    columns: { role: true },
  })
  if (!row) return false
  if (isTeamMember(row.role)) return true
  const { segmentIdsForPrincipal } =
    await import('@/lib/server/domains/segments/segment-membership.service')
  const mine = await segmentIdsForPrincipal(principalId)
  return allowed.some((id) => mine.has(id as SegmentId))
}
