/**
 * Projects against the real database (rolled back after each test): the
 * slug rules, soft delete, and the refusal to delete a project still in use.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'
import { boards, helpCenterCategories, roadmaps, segments, sql, eq } from '@/lib/server/db'
import { ConflictError, NotFoundError, ValidationError } from '@/lib/shared/errors'

vi.mock('@/lib/server/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))

const {
  createProject,
  updateProject,
  deleteProject,
  listProjects,
  getProjectBySlug,
  getProjectById,
  isReservedProjectSlug,
} = await import('../project.service')

const fixture = await createDbTestFixture({
  probe: async (db) => {
    await db.execute(sql`SELECT project_id FROM boards LIMIT 0`)
  },
})

const UNKNOWN_PROJECT = 'project_01h455vb4pex5vsknk084sn02q' as never
const UNKNOWN_SEGMENT = 'segment_01h455vb4pex5vsknk084sn02q' as never

describe.skipIf(!fixture.available)('projects', () => {
  beforeEach(fixture.begin)
  afterEach(fixture.rollback)
  afterAll(fixture.close)

  it('re-exports the reserved-slug check', () => {
    expect(isReservedProjectSlug('admin')).toBe(true)
  })

  it('creates a project and finds it by slug and id', async () => {
    const project = await createProject({ slug: 'tajer-pro', name: ' Tajer Pro ' })
    expect(project).toMatchObject({
      slug: 'tajer-pro',
      name: 'Tajer Pro',
      description: null,
      segmentId: null,
      isDefault: false,
      deletedAt: null,
    })
    expect((await getProjectBySlug('tajer-pro'))?.id).toBe(project.id)
    expect((await getProjectById(project.id))?.slug).toBe('tajer-pro')
    expect(await getProjectBySlug('missing')).toBeNull()
  })

  it('places new projects after the last one and lists them in order', async () => {
    await createProject({ slug: 'aa', name: 'A' })
    await createProject({ slug: 'bb', name: 'B' })
    await createProject({ slug: 'cc', name: 'C', position: 0 })
    const listed = await listProjects()
    expect(listed.map((p) => p.slug).sort()).toEqual(['aa', 'bb', 'cc'])
    const positions = listed.map((p) => p.position)
    expect(positions).toEqual([...positions].sort((x, y) => x - y))
    expect(listed.find((p) => p.slug === 'bb')!.position).toBeGreaterThan(
      listed.find((p) => p.slug === 'aa')!.position
    )
  })

  it('rejects a slug that is reserved, malformed or taken', async () => {
    await expect(createProject({ slug: 'admin', name: 'X' })).rejects.toBeInstanceOf(
      ValidationError
    )
    await expect(createProject({ slug: 'HC', name: 'X' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createProject({ slug: 'a b', name: 'X' })).rejects.toBeInstanceOf(ValidationError)
    await expect(createProject({ slug: 'ok-slug', name: '  ' })).rejects.toBeInstanceOf(
      ValidationError
    )
    await createProject({ slug: 'taken', name: 'One' })
    await expect(createProject({ slug: 'taken', name: 'Two' })).rejects.toBeInstanceOf(
      ConflictError
    )
  })

  it('refuses an unknown segment as the gate and lets the gate be cleared', async () => {
    const [segment] = await testDb
      .insert(segments)
      .values({ name: 'Paid', slug: 'tajer-paid' })
      .returning()
    const gated = await createProject({ slug: 'gated', name: 'G', segmentId: segment!.id })
    expect(gated.segmentId).toBe(segment!.id)
    await expect(
      createProject({ slug: 'bad-seg', name: 'B', segmentId: UNKNOWN_SEGMENT })
    ).rejects.toBeInstanceOf(ValidationError)
    await updateProject(gated.id, { segmentId: null })
    expect((await getProjectById(gated.id))?.segmentId).toBeNull()
  })

  it('updates fields and checks the new slug the same way', async () => {
    const project = await createProject({ slug: 'old-slug', name: 'Old' })
    await createProject({ slug: 'other', name: 'Other' })
    const updated = await updateProject(project.id, {
      slug: 'new-slug',
      name: 'New',
      description: 'About it',
    })
    expect(updated).toMatchObject({ slug: 'new-slug', name: 'New', description: 'About it' })
    await expect(updateProject(project.id, { slug: 'other' })).rejects.toBeInstanceOf(ConflictError)
    await expect(updateProject(project.id, { slug: 'settings' })).rejects.toBeInstanceOf(
      ValidationError
    )
    // Keeping its own slug is not a conflict.
    await expect(updateProject(project.id, { slug: 'new-slug' })).resolves.toBeTruthy()
    await expect(updateProject(UNKNOWN_PROJECT, { name: 'x' })).rejects.toBeInstanceOf(
      NotFoundError
    )
  })

  it.each(['board', 'roadmap', 'collection'] as const)(
    'refuses to delete a project while a %s is assigned, and releases nothing',
    async (kind) => {
      const project = await createProject({ slug: 'snapshot', name: 'Snapshot' })
      const table = { board: boards, roadmap: roadmaps, collection: helpCenterCategories }[kind]
      const [row] = await testDb
        .insert(table)
        .values({ name: 'Ideas', slug: 'ideas', projectId: project.id })
        .returning()

      await expect(deleteProject(project.id)).rejects.toMatchObject({
        code: 'PROJECT_IN_USE',
        message: expect.stringContaining(`1 ${kind}`),
      })
      expect((await getProjectById(project.id))?.id).toBe(project.id)
      const [kept] = await testDb.select().from(table).where(eq(table.id, row!.id))
      expect(kept?.projectId).toBe(project.id)
    }
  )

  it('soft-deletes an unused project and frees its slug; deleted content does not hold it', async () => {
    const project = await createProject({ slug: 'snapshot', name: 'Snapshot' })
    const [board] = await testDb
      .insert(boards)
      .values({ name: 'Ideas', slug: 'ideas', projectId: project.id, deletedAt: new Date() })
      .returning()

    await deleteProject(project.id)

    expect(await getProjectBySlug('snapshot')).toBeNull()
    expect(await getProjectById(project.id)).toBeNull()
    expect(await listProjects()).toEqual([])
    // The deleted board keeps its project: restoring it must not publish it.
    const [boardRow] = await testDb.select().from(boards).where(eq(boards.id, board!.id))
    expect(boardRow?.projectId).toBe(project.id)

    // The slug can be used again, and deleting twice is a not-found.
    expect((await createProject({ slug: 'snapshot', name: 'Snapshot 2' })).slug).toBe('snapshot')
    await expect(deleteProject(project.id)).rejects.toBeInstanceOf(NotFoundError)
  })
})
