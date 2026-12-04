/** Support can be limited to chosen segments; team members are never limited. */
import { describe, it, expect } from 'vitest'
import { canSendVisitorMessage, canStartConversation, isInSupportAudience } from '../conversation'
import type { Actor } from '../types'
import type { PrincipalId, SegmentId } from '@quackback/ids'

const PAID = 'segment_paid' as SegmentId
const READER = 'segment_reader' as SegmentId
const ME = 'principal_me' as PrincipalId

const actor = (segments: SegmentId[], role: Actor['role'] = 'user'): Actor => ({
  principalId: ME,
  role,
  principalType: 'user',
  segmentIds: new Set(segments),
})
const conv = { visitorPrincipalId: ME, status: 'open' as const }

describe('support audience', () => {
  it('is everyone when no segment is chosen', () => {
    expect(isInSupportAudience(actor([]), [])).toBe(true)
    expect(isInSupportAudience(actor([]), undefined)).toBe(true)
  })

  it('is members of a chosen segment only', () => {
    expect(isInSupportAudience(actor([PAID]), [PAID])).toBe(true)
    expect(isInSupportAudience(actor([READER]), [PAID])).toBe(false)
  })

  it.each(['admin', 'member'] as const)('always includes a %s', (role) => {
    expect(isInSupportAudience(actor([], role), [PAID])).toBe(true)
  })

  it('refuses a start and a reply from outside the audience', () => {
    expect(canStartConversation(actor([READER]), [PAID]).allowed).toBe(false)
    expect(canSendVisitorMessage(actor([READER]), conv, [PAID]).allowed).toBe(false)
  })

  it('allows a start and a reply from inside it', () => {
    expect(canStartConversation(actor([PAID]), [PAID]).allowed).toBe(true)
    expect(canSendVisitorMessage(actor([PAID]), conv, [PAID]).allowed).toBe(true)
  })
})
