/**
 * The portal's own server functions, as a visitor of one project meets them:
 * project A's visitor opens project B's post and board by id and by slug and
 * gets "not found" (the functions answer null, which the routes turn into a
 * 404), while A's own content keeps working. A request that names no project
 * opens no gated project's content either.
 *
 * Real Postgres; the session and the portal gate are the test's input.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createId, type BoardId, type PostId, type PrincipalId } from '@quackback/ids'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'
import { boards, posts, principal } from '@/lib/server/db'
import { runWithLogContext } from '@/lib/server/log-context'
import {
  setProjectAccess,
  setRequestProject,
  type ProjectAccess,
  type RequestProject,
} from '@/lib/server/policy/project-scope'

vi.mock('@tanstack/react-start', () => ({
  createServerOnlyFn: <T>(fn: T) => fn,
  createServerFn: () => {
    const chain = {
      validator() {
        return chain
      },
      handler<T>(fn: T) {
        return fn
      },
    }
    return chain
  },
}))
vi.mock('@tanstack/react-start/server', () => ({
  getRequestHeaders: () => new Headers(),
}))
vi.mock('@/lib/server/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))
vi.mock('../portal-access', () => ({
  resolvePortalAccessForRequest: async () => ({ granted: true }),
}))
vi.mock('../auth-helpers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../auth-helpers')>()),
  getOptionalAuth: async () => null,
}))

const { createProject } = await import('@/lib/server/domains/projects/project.service')
const portal = await import('../portal')

const fixture = await createDbTestFixture({
  probe: async (db) => {
    const { sql } = await import('drizzle-orm')
    await db.execute(sql`SELECT project_id FROM boards LIMIT 0`)
  },
})

const AUTHOR = createId('principal') as PrincipalId

interface Side {
  project: RequestProject
  boardSlug: string
  postId: PostId
}

async function seedSide(slug: string): Promise<Side> {
  const project = await createProject({ slug, name: slug })
  const boardId = createId('board') as BoardId
  const postId = createId('post') as PostId
  await testDb
    .insert(boards)
    .values({ id: boardId, slug: `${slug}-ideas`, name: slug, projectId: project.id })
  await testDb
    .insert(posts)
    .values({ id: postId, boardId, title: `${slug} idea`, content: 'body', principalId: AUTHOR })
  return {
    project: { id: project.id, slug: project.slug, segmentId: null },
    boardSlug: `${slug}-ideas`,
    postId,
  }
}

function asVisitorOf<T>(
  project: RequestProject | null,
  fn: () => Promise<T>,
  access: ProjectAccess = { enabled: true, projects: [] }
): Promise<T> {
  return runWithLogContext({ request_id: 'portal-isolation-test' }, async () => {
    setProjectAccess(access)
    setRequestProject(project)
    return fn()
  })
}

const fetchBoard = portal.fetchPublicBoardBySlug as unknown as (args: {
  data: { slug: string }
}) => Promise<{ id: string } | null>
const fetchPost = (postId: PostId) =>
  portal.runFetchPublicPostDetail(null, { postId } as Parameters<
    typeof portal.runFetchPublicPostDetail
  >[1])

describe.skipIf(!fixture.available)("a project's visitor on the portal", () => {
  let a: Side
  let b: Side

  beforeEach(async () => {
    await fixture.begin()
    await testDb.insert(principal).values({ id: AUTHOR, createdAt: new Date() })
    a = await seedSide('app-a')
    b = await seedSide('app-b')
  })
  afterEach(fixture.rollback)
  afterAll(fixture.close)

  it("gets 'not found' for project B's post by id, and A's own post as usual", async () => {
    await asVisitorOf(a.project, async () => {
      expect(await fetchPost(b.postId)).toBeNull()
      expect((await fetchPost(a.postId))?.id).toBe(a.postId)
    })
  })

  it("gets 'not found' for project B's board by slug, and A's own board as usual", async () => {
    await asVisitorOf(a.project, async () => {
      expect(await fetchBoard({ data: { slug: b.boardSlug } })).toBeNull()
      expect((await fetchBoard({ data: { slug: a.boardSlug } }))?.id).toBeTruthy()
    })
  })

  it('B sees the mirror image', async () => {
    await asVisitorOf(b.project, async () => {
      expect(await fetchPost(a.postId)).toBeNull()
      expect((await fetchPost(b.postId))?.id).toBe(b.postId)
    })
  })

  it('with the flag off both posts open', async () => {
    await asVisitorOf(
      null,
      async () => {
        expect((await fetchPost(a.postId))?.id).toBe(a.postId)
        expect((await fetchPost(b.postId))?.id).toBe(b.postId)
      },
      { enabled: false, projects: [] }
    )
  })

  it("an unprefixed URL opens no gated project's post or board", async () => {
    await asVisitorOf(
      null,
      async () => {
        expect(await fetchPost(b.postId)).toBeNull()
        expect(await fetchBoard({ data: { slug: b.boardSlug } })).toBeNull()
        expect((await fetchPost(a.postId))?.id).toBe(a.postId)
      },
      {
        enabled: true,
        projects: [
          { id: a.project.id, segmentId: null },
          { id: b.project.id, segmentId: createId('segment') },
        ],
      }
    )
  })
})
