/**
 * The projects a viewer may see in the portal's switcher and chooser: a gated
 * project only for its segment's members and for teammates, and none at all
 * with the flag off. Each project says which sections (boards, roadmap, help
 * center) it has, so the switcher can keep the page's section.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createId } from '@quackback/ids'
import type { BoardId, PrincipalId, SegmentId } from '@quackback/ids'
import { boards, helpCenterCategories, roadmaps, segments } from '@/lib/server/db'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'
import { ANONYMOUS_ACTOR, type Actor } from '@/lib/server/policy/types'

const state = vi.hoisted(() => ({ flagOn: true }))

vi.mock('@/lib/server/db', async (original) => ({
  ...(await original<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))
vi.mock('@/lib/server/domains/settings/settings.service', () => ({
  getFeatureFlags: async () => ({ multipleProjects: state.flagOn }),
}))

const { createProject } = await import('../project.service')
const { listVisibleProjects } = await import('../project.visible')

const fixture = await createDbTestFixture({
  probe: async (db) => {
    const { sql } = await import('drizzle-orm')
    await db.execute(sql`SELECT project_id FROM kb_categories LIMIT 0`)
  },
})

const member = (segmentId: SegmentId): Actor => ({
  principalId: createId('principal') as PrincipalId,
  role: 'user',
  principalType: 'user',
  segmentIds: new Set([segmentId]),
})
const lapsed: Actor = { ...member(createId('segment') as SegmentId), segmentIds: new Set() }
const teammate: Actor = { ...lapsed, role: 'admin' }

describe.skipIf(!fixture.available)('listVisibleProjects', () => {
  let paidSegment: SegmentId

  beforeEach(async () => {
    state.flagOn = true
    await fixture.begin()
    const [segment] = await testDb
      .insert(segments)
      .values({ name: 'Paid', slug: 'tajer-paid' })
      .returning()
    paidSegment = segment!.id
    const open = await createProject({ slug: 'snapshot', name: 'Snapshot', position: 2 })
    await createProject({
      slug: 'tajer-pro',
      name: 'Tajer Pro',
      description: 'Sales popups',
      segmentId: paidSegment,
      position: 1,
    })
    // The open project has a board and a roadmap but no help center.
    await testDb
      .insert(boards)
      .values({ id: createId('board') as BoardId, slug: 'snap', name: 'Snap', projectId: open.id })
    await testDb.insert(roadmaps).values({
      slug: 'snap-plan',
      name: 'Plan',
      type: 'date',
      frequency: 'monthly',
      projectId: open.id,
    })
  })
  afterEach(fixture.rollback)
  afterAll(fixture.close)

  it('hides a gated project from an outsider and from a lapsed member', async () => {
    for (const actor of [ANONYMOUS_ACTOR, lapsed]) {
      expect((await listVisibleProjects(actor)).map((p) => p.slug)).toEqual(['snapshot'])
    }
  })

  it('shows a gated project to a member of its segment, in display order', async () => {
    expect((await listVisibleProjects(member(paidSegment))).map((p) => p.slug)).toEqual([
      'tajer-pro',
      'snapshot',
    ])
  })

  it('shows every project to a teammate', async () => {
    expect((await listVisibleProjects(teammate)).map((p) => p.slug)).toEqual([
      'tajer-pro',
      'snapshot',
    ])
  })

  it('never exposes the gate, and says which sections exist', async () => {
    const [tajer, snap] = await listVisibleProjects(teammate)
    expect(tajer).toEqual({
      id: expect.any(String),
      slug: 'tajer-pro',
      name: 'Tajer Pro',
      description: 'Sales popups',
      sections: { boards: false, roadmap: false, helpCenter: false },
    })
    expect(snap!.sections).toEqual({ boards: true, roadmap: true, helpCenter: false })
    expect(Object.keys(tajer!)).not.toContain('segmentId')
  })

  it('notes a help center once a collection is assigned', async () => {
    const [snap] = await listVisibleProjects(teammate).then((all) =>
      all.filter((p) => p.slug === 'snapshot')
    )
    await testDb
      .insert(helpCenterCategories)
      .values({ slug: 'g', name: 'Guides', projectId: snap!.id as never })
    const again = await listVisibleProjects(teammate)
    expect(again.find((p) => p.slug === 'snapshot')!.sections.helpCenter).toBe(true)
  })

  it('lists nothing with the flag off', async () => {
    state.flagOn = false
    expect(await listVisibleProjects(teammate)).toEqual([])
  })
})
