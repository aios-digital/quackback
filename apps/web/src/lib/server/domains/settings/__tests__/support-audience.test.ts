/** Who may use support at all, asked by principal id. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrincipalId } from '@quackback/ids'

const state = vi.hoisted(() => ({
  allowed: [] as string[],
  role: 'user' as string | null,
  segments: [] as string[],
  testOwner: null as string | null,
}))

vi.mock('../settings.service', () => ({
  getPortalConfig: async () => ({ support: { allowedSegmentIds: state.allowed } }),
}))
vi.mock('@/lib/server/db', async (orig) => ({
  ...(await orig<typeof import('@/lib/server/db')>()),
  db: { query: { principal: { findFirst: async () => ({ role: state.role }) } } },
}))
vi.mock('@/lib/server/domains/segments/segment-membership.service', () => ({
  segmentIdsForPrincipal: async () => new Set(state.segments),
}))
vi.mock('@/lib/server/test-data', () => ({
  activeTestOwnerOf: async () => state.testOwner,
}))

import { isInSupportAudienceFor } from '../support-audience'
import { getSupportSegmentIds } from '../settings.support'

const ME = 'principal_me' as PrincipalId

beforeEach(() => {
  Object.assign(state, { allowed: ['segment_paid'], role: 'user', segments: [], testOwner: null })
})

describe('isInSupportAudienceFor', () => {
  it('lets everyone in when no segment is chosen', async () => {
    state.allowed = []
    expect(await isInSupportAudienceFor(null)).toBe(true)
  })
  it('refuses a visitor with no principal, and one outside the segments', async () => {
    expect(await isInSupportAudienceFor(null)).toBe(false)
    expect(await isInSupportAudienceFor(ME)).toBe(false)
  })
  it('lets a segment member and a teammate in', async () => {
    state.segments = ['segment_paid']
    expect(await isInSupportAudienceFor(ME)).toBe(true)
    state.segments = []
    state.role = 'member'
    expect(await isInSupportAudienceFor(ME)).toBe(true)
  })
  it("lets a teammate's test customer in, here and in the send check", async () => {
    state.testOwner = 'principal_owner'
    expect(await isInSupportAudienceFor(ME)).toBe(true)
    expect(await getSupportSegmentIds(ME)).toEqual([])
  })
  it('keeps the chosen segments for everyone else', async () => {
    expect(await getSupportSegmentIds(ME)).toEqual(['segment_paid'])
  })
})
