/**
 * Assigning boards, roadmaps and help center collections to a project, against
 * the real database (rolled back after each test). A collection under a parent
 * always follows its parent's project.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'
import { eq, sql } from '@/lib/server/db'
import { helpCenterCategories } from '@/lib/server/db'
import { ValidationError } from '@/lib/shared/errors'
import type { BoardId, KbCategoryId, RoadmapId } from '@quackback/ids'

vi.mock('@/lib/server/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))
vi.mock('@/lib/server/domains/plan-limits/plan-limits.cache', () => ({
  invalidatePlanLimits: async () => undefined,
}))
vi.mock('@/lib/server/domains/settings/tier-limits.service', () => ({
  getTierLimits: async () => ({ maxBoards: null }),
}))
vi.mock('@/lib/server/events/emit', () => ({ emitBestEffort: async () => undefined }))

const { createProject } = await import('../project.service')
const { createBoard, updateBoard } = await import('../../boards/board.service')
const { createRoadmap, updateRoadmap } = await import('../../roadmaps/roadmap.service')
const { createCategory, updateCategory } =
  await import('../../help-center/help-center.category.service')

const fixture = await createDbTestFixture({
  probe: async (db) => {
    await db.execute(sql`SELECT project_id FROM kb_categories LIMIT 0`)
  },
})

const UNKNOWN_PROJECT = 'project_01h455vb4pex5vsknk084sn02q' as never

describe.skipIf(!fixture.available)('assigning content to a project', () => {
  beforeEach(fixture.begin)
  afterEach(fixture.rollback)
  afterAll(fixture.close)

  it('stores the project of a board, changes it and clears it', async () => {
    const a = await createProject({ slug: 'app-a', name: 'A' })
    const b = await createProject({ slug: 'app-b', name: 'B' })

    const board = await createBoard({ name: 'Ideas', projectId: a.id })
    expect(board.projectId).toBe(a.id)
    expect((await updateBoard(board.id as BoardId, { projectId: b.id })).projectId).toBe(b.id)
    expect((await updateBoard(board.id as BoardId, { name: 'Renamed' })).projectId).toBe(b.id)
    expect((await updateBoard(board.id as BoardId, { projectId: null })).projectId).toBeNull()

    expect((await createBoard({ name: 'Plain' })).projectId).toBeNull()
    await expect(createBoard({ name: 'Bad', projectId: UNKNOWN_PROJECT })).rejects.toBeInstanceOf(
      ValidationError
    )
  })

  it('stores the project of a roadmap, changes it and clears it', async () => {
    const a = await createProject({ slug: 'app-a', name: 'A' })
    const b = await createProject({ slug: 'app-b', name: 'B' })

    const roadmap = await createRoadmap({ name: 'Plan', slug: 'plan', projectId: a.id })
    expect(roadmap.projectId).toBe(a.id)
    const moved = await updateRoadmap(roadmap.id as RoadmapId, { projectId: b.id })
    expect(moved.projectId).toBe(b.id)
    expect((await updateRoadmap(roadmap.id as RoadmapId, { name: 'Plan 2' })).projectId).toBe(b.id)
    expect((await updateRoadmap(roadmap.id as RoadmapId, { projectId: null })).projectId).toBeNull()
    await expect(
      createRoadmap({ name: 'Bad', slug: 'bad', projectId: UNKNOWN_PROJECT })
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('a collection under a parent takes its parent project, however it is created or moved', async () => {
    const a = await createProject({ slug: 'app-a', name: 'A' })
    const b = await createProject({ slug: 'app-b', name: 'B' })

    const parent = await createCategory({ name: 'Guides', projectId: a.id })
    expect(parent.projectId).toBe(a.id)

    // An explicit other project is ignored: the parent decides.
    const child = await createCategory({ name: 'Setup', parentId: parent.id, projectId: b.id })
    expect(child.projectId).toBe(a.id)
    const plainChild = await createCategory({ name: 'Billing', parentId: parent.id })
    expect(plainChild.projectId).toBe(a.id)

    // Asking to change a child's project alone changes nothing.
    const stay = await updateCategory(child.id as KbCategoryId, { projectId: b.id })
    expect(stay.projectId).toBe(a.id)

    // Changing the parent's project carries every descendant with it.
    const grandchild = await createCategory({ name: 'Steps', parentId: child.id })
    await updateCategory(parent.id as KbCategoryId, { projectId: b.id })
    const rows = await testDb.select().from(helpCenterCategories)
    const projectOf = (id: string) => rows.find((row) => row.id === id)?.projectId
    expect(projectOf(parent.id)).toBe(b.id)
    expect(projectOf(child.id)).toBe(b.id)
    expect(projectOf(plainChild.id)).toBe(b.id)
    expect(projectOf(grandchild.id)).toBe(b.id)

    // Moving a collection under another parent joins that parent's project.
    const other = await createCategory({ name: 'Other app', projectId: a.id })
    await updateCategory(plainChild.id as KbCategoryId, { parentId: other.id })
    const [moved] = await testDb
      .select()
      .from(helpCenterCategories)
      .where(eq(helpCenterCategories.id, plainChild.id))
    expect(moved?.projectId).toBe(a.id)

    // A collection moved to the top level keeps its project until changed.
    await updateCategory(plainChild.id as KbCategoryId, { parentId: null })
    const [top] = await testDb
      .select()
      .from(helpCenterCategories)
      .where(eq(helpCenterCategories.id, plainChild.id))
    expect(top?.projectId).toBe(a.id)

    await expect(
      createCategory({ name: 'Bad', projectId: UNKNOWN_PROJECT })
    ).rejects.toBeInstanceOf(ValidationError)
  })
})
