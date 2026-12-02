/**
 * The gate without a project on the request, against the real database
 * (rolled back after each test). The request's project comes from the URL
 * prefix or a header the client chooses, so leaving it out must not open a
 * gated project: with `multipleProjects` on, everyone but the team sees only
 * content with no project, or of a project they may see.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createId } from '@quackback/ids'
import type {
  BoardId,
  ChangelogId,
  KbArticleId,
  KbCategoryId,
  PostCommentId,
  PostId,
  PrincipalId,
  RoadmapId,
  SegmentId,
} from '@quackback/ids'
import {
  boards,
  changelogEntries,
  changelogEntryPosts,
  helpCenterArticles,
  helpCenterCategories,
  postComments,
  posts,
  principal,
  roadmaps,
  segments,
} from '@/lib/server/db'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'
import { runWithLogContext } from '@/lib/server/log-context'
import { ANONYMOUS_ACTOR, type Actor } from '@/lib/server/policy/types'

const flags = vi.hoisted(() => ({ multipleProjects: true }))

vi.mock('@/lib/server/db', async (original) => ({
  ...(await original<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))
vi.mock('@/lib/server/domains/settings/settings.service', async (original) => ({
  ...(await original<typeof import('@/lib/server/domains/settings/settings.service')>()),
  getFeatureFlags: async () => ({ multipleProjects: flags.multipleProjects }),
  isFeatureEnabled: async () => true,
  getPortalConfig: async () => ({ access: { visibility: 'public' } }),
  getHelpCenterConfig: async () => ({}),
}))
vi.mock('@/lib/server/domains/settings/section-links', () => ({
  getSectionOrigins: async () => {
    const { allOnPrimary } = await import('@/lib/shared/section-links')
    return allOnPrimary('https://p.example.com')
  },
}))
vi.mock('@/lib/server/domains/help-center/help-center-embedding.service', () => ({
  generateKbQueryEmbedding: async () => null,
}))

const { createProject } = await import('../project.service')
const { loadProjectAccess } = await import('../project.access')
const { listPublicBoardsWithStats, getPublicBoardBySlug, getPublicBoardById } =
  await import('../../boards/board.public')
const { listPublicPosts } = await import('../../posts/post.public')
const { getPublicPostDetail } = await import('../../posts/post.public.detail')
const { assertPostViewable, assertPostVotable, assertCommentViewable } =
  await import('../../posts/post.access')
const { getPostMergeInfo } = await import('../../posts/post.merge')
const { createComment } = await import('../../comments/comment.service')
const { listPublicRoadmaps } = await import('../../roadmaps/roadmap.service')
const { getPublicRoadmapPosts } = await import('../../roadmaps/roadmap.query')
const helpCenterCategoryService = await import('../../help-center/help-center.category.service')
const helpCenterArticleService = await import('../../help-center/help-center.article.service')
const { searchArticleIdsRanked } = await import('../../help-center/help-center-search.service')
const { getPublicChangelogById, listPublicChangelogs } =
  await import('../../changelog/changelog.public')
const { postsVisibilityConditions } = await import('../../assistant/posts-retrieval')
const { canCreatePost, canViewBoard } = await import('@/lib/server/policy')

const fixture = await createDbTestFixture({
  probe: async (db) => {
    const { sql } = await import('drizzle-orm')
    await db.execute(sql`SELECT project_id FROM kb_categories LIMIT 0`)
  },
})

const AUTHOR = createId('principal') as PrincipalId
const SEGMENT = createId('segment') as SegmentId

const outsider: Actor = {
  principalId: createId('principal') as PrincipalId,
  role: 'user',
  principalType: 'user',
  segmentIds: new Set([createId('segment') as SegmentId]),
  permissions: new Set(),
}
/** Signed in, but no longer in the segment (the subscription lapsed). */
const lapsed: Actor = { ...outsider, segmentIds: new Set() }
const member: Actor = { ...outsider, segmentIds: new Set([SEGMENT]) }
const team: Actor = {
  principalId: createId('principal') as PrincipalId,
  role: 'admin',
  principalType: 'user',
  segmentIds: new Set(),
}

interface Side {
  boardId: BoardId
  boardSlug: string
  roadmapId: RoadmapId
  categoryId: KbCategoryId
  categorySlug: string
  postId: PostId
  commentId: PostCommentId
  articleId: KbArticleId
  articleSlug: string
}

/** One app's content; `projectId` null is content of no project. */
async function seedSide(slug: string, projectId: Awaited<ReturnType<typeof projectOf>> | null) {
  const side: Side = {
    boardId: createId('board') as BoardId,
    boardSlug: `${slug}-ideas`,
    roadmapId: createId('roadmap') as RoadmapId,
    categoryId: createId('kb_category') as KbCategoryId,
    categorySlug: `${slug}-guides`,
    postId: createId('post') as PostId,
    commentId: createId('post_comment') as PostCommentId,
    articleId: createId('kb_article') as KbArticleId,
    articleSlug: `${slug}-how-to`,
  }
  await testDb
    .insert(boards)
    .values({ id: side.boardId, slug: side.boardSlug, name: slug, projectId })
  await testDb.insert(roadmaps).values({
    id: side.roadmapId,
    slug: `${slug}-plan`,
    name: `${slug} plan`,
    type: 'date',
    frequency: 'monthly',
    projectId,
  })
  await testDb
    .insert(helpCenterCategories)
    .values({ id: side.categoryId, slug: side.categorySlug, name: slug, projectId })
  await testDb.insert(posts).values({
    id: side.postId,
    boardId: side.boardId,
    title: `${slug} unique idea`,
    content: 'body',
    principalId: AUTHOR,
  })
  await testDb.insert(postComments).values({
    id: side.commentId,
    postId: side.postId,
    content: 'a comment',
    principalId: AUTHOR,
  })
  await testDb.insert(helpCenterArticles).values({
    id: side.articleId,
    categoryId: side.categoryId,
    slug: side.articleSlug,
    title: `${slug} how to`,
    content: 'widgets '.repeat(40),
    principalId: AUTHOR,
    publishedAt: new Date(Date.now() - 60_000),
  })
  return side
}

async function projectOf(slug: string, segmentId: SegmentId | null) {
  return (await createProject({ slug, name: slug, segmentId })).id
}

/** Run `fn` as a request that names no project, its access resolved. */
function unprefixed<T>(fn: () => Promise<T>): Promise<T> {
  return runWithLogContext({ request_id: 'default-scope-test' }, async () => {
    await loadProjectAccess()
    return fn()
  })
}

describe.skipIf(!fixture.available)('a request that names no project', () => {
  let gated: Side
  let open: Side
  let none: Side

  beforeEach(async () => {
    flags.multipleProjects = true
    await fixture.begin()
    await testDb.insert(principal).values({ id: AUTHOR, createdAt: new Date() })
    await testDb
      .insert(segments)
      .values({ id: SEGMENT, name: 'paid', slug: 'paid-default-scope', type: 'manual' })
    gated = await seedSide('paid-app', await projectOf('paid-app', SEGMENT))
    open = await seedSide('free-app', await projectOf('free-app', null))
    none = await seedSide('shared', null)
  })
  afterEach(fixture.rollback)
  afterAll(fixture.close)

  async function seenBy(actor: Actor) {
    return {
      boards: (await listPublicBoardsWithStats(actor)).map((x) => x.id),
      boardBySlug: (await getPublicBoardBySlug(gated.boardSlug, actor))?.id ?? null,
      boardById: (await getPublicBoardById(gated.boardId, actor))?.id ?? null,
      feed: (await listPublicPosts({ actor })).items.map((p) => p.id),
      post: (await getPublicPostDetail(gated.postId, actor))?.id ?? null,
      roadmaps: (await listPublicRoadmaps(actor)).map((r) => r.id),
      categories: (await helpCenterCategoryService.listPublicCategories(actor)).map((c) => c.id),
      category: await helpCenterCategoryService
        .getPublicCategoryBySlug(gated.categorySlug, actor)
        .then((x) => x.id)
        .catch(() => null),
      article: await helpCenterArticleService
        .getPublicArticleBySlug(gated.articleSlug, actor)
        .then((x) => x.id)
        .catch(() => null),
      search: await searchArticleIdsRanked('widgets', { audience: 'public', viewer: actor }),
    }
  }

  async function expectGatedHidden(actor: Actor) {
    await unprefixed(async () => {
      const seen = await seenBy(actor)
      expect(seen.boards).toEqual(expect.arrayContaining([open.boardId, none.boardId]))
      expect(seen.boards).not.toContain(gated.boardId)
      expect(seen.boardBySlug).toBeNull()
      expect(seen.boardById).toBeNull()
      expect(seen.feed.sort()).toEqual([open.postId, none.postId].sort())
      expect(seen.post).toBeNull()
      expect(seen.roadmaps).not.toContain(gated.roadmapId)
      expect(seen.roadmaps).toEqual(expect.arrayContaining([open.roadmapId, none.roadmapId]))
      await expect(getPublicRoadmapPosts(gated.roadmapId, {}, actor)).rejects.toMatchObject({
        code: 'ROADMAP_NOT_FOUND',
      })
      expect(seen.categories).not.toContain(gated.categoryId)
      expect(seen.categories).toEqual(expect.arrayContaining([open.categoryId, none.categoryId]))
      expect(seen.category).toBeNull()
      expect(seen.article).toBeNull()
      expect(seen.search).not.toContain(gated.articleId)

      // Writes by id.
      await expect(assertPostViewable(gated.postId, actor)).rejects.toMatchObject({
        code: 'POST_NOT_FOUND',
      })
      await expect(assertPostVotable(gated.postId, actor)).rejects.toMatchObject({
        code: 'POST_NOT_FOUND',
      })
      await expect(assertCommentViewable(gated.commentId, actor)).rejects.toMatchObject({
        code: 'COMMENT_NOT_FOUND',
      })
      await expect(
        createComment(
          { postId: gated.postId, content: 'let me in' },
          { principalId: AUTHOR, role: 'user' },
          actor
        )
      ).rejects.toMatchObject({ code: 'POST_NOT_FOUND' })
      const [board] = await testDb.query.boards.findMany({
        where: (t, { eq }) => eq(t.id, gated.boardId),
      })
      expect(canViewBoard(actor, board!).allowed).toBe(false)
      expect(canCreatePost(actor, board!, undefined).allowed).toBe(false)

      // The open app and the shared content are as usual.
      await expect(assertPostViewable(open.postId, actor)).resolves.toBeUndefined()
      await expect(assertPostViewable(none.postId, actor)).resolves.toBeUndefined()
    })
  }

  it.each([
    ['an anonymous visitor', ANONYMOUS_ACTOR],
    ['a signed-in outsider', outsider],
    ['a member whose segment lapsed', lapsed],
  ])('hides the gated project from %s, reads and writes', async (_label, actor) => {
    await expectGatedHidden(actor)
  })

  it.each([
    ['a member of its segment', member],
    ['a teammate', team],
  ])('shows it to %s', async (_label, actor) => {
    await unprefixed(async () => {
      const seen = await seenBy(actor)
      expect(seen.boards).toEqual(expect.arrayContaining([gated.boardId, open.boardId]))
      expect(seen.post).toBe(gated.postId)
      expect(seen.roadmaps).toContain(gated.roadmapId)
      expect(seen.categories).toContain(gated.categoryId)
      expect(seen.article).toBe(gated.articleId)
      await expect(assertPostVotable(gated.postId, actor)).resolves.toBeUndefined()
    })
  })

  it('shows a visitor with no visible project only the shared content in the feed', async () => {
    const { projects } = await import('@/lib/server/db')
    const { eq } = await import('drizzle-orm')
    await testDb.update(projects).set({ segmentId: SEGMENT }).where(eq(projects.slug, 'free-app'))
    await unprefixed(async () => {
      expect((await listPublicPosts({ actor: ANONYMOUS_ACTOR })).items.map((p) => p.id)).toEqual([
        none.postId,
      ])
      expect((await listPublicBoardsWithStats(ANONYMOUS_ACTOR)).map((x) => x.id)).toEqual([
        none.boardId,
      ])
    })
  })

  it('changes nothing with the flag off', async () => {
    flags.multipleProjects = false
    await unprefixed(async () => {
      const seen = await seenBy(ANONYMOUS_ACTOR)
      expect(seen.boards).toContain(gated.boardId)
      expect(seen.post).toBe(gated.postId)
      expect(seen.roadmaps).toContain(gated.roadmapId)
      expect(seen.categories).toContain(gated.categoryId)
      expect(seen.article).toBe(gated.articleId)
    })
  })

  it('fails closed where the access was never resolved', async () => {
    // No scope at all (a path that skipped the middleware and the job runner):
    // nothing assigned to a project, open or gated, is shown to a non-team viewer.
    const feed = (await listPublicPosts({ actor: member })).items.map((p) => p.id)
    expect(feed).toEqual([none.postId])
    expect(await getPublicPostDetail(gated.postId, ANONYMOUS_ACTOR)).toBeNull()
    expect((await getPublicPostDetail(gated.postId, team))?.id).toBe(gated.postId)
  })

  it('does not name a gated merge target to an outsider', async () => {
    const { eq } = await import('drizzle-orm')
    await testDb
      .update(posts)
      .set({ canonicalPostId: gated.postId, mergedAt: new Date() })
      .where(eq(posts.id, none.postId))
    await unprefixed(async () => {
      expect(await getPostMergeInfo(none.postId, ANONYMOUS_ACTOR)).toBeNull()
      expect((await getPostMergeInfo(none.postId, member))?.canonicalPostId).toBe(gated.postId)
    })
  })

  it("leaves a gated project's post out of a changelog entry's linked posts", async () => {
    const entryId = createId('changelog') as ChangelogId
    await testDb.insert(changelogEntries).values({
      id: entryId,
      title: 'Release',
      content: 'notes',
      principalId: AUTHOR,
      publishedAt: new Date(Date.now() - 60_000),
    })
    await testDb.insert(changelogEntryPosts).values([
      { changelogEntryId: entryId, postId: gated.postId },
      { changelogEntryId: entryId, postId: open.postId },
    ])
    const linked = async (actor: Actor) => {
      const one = await getPublicChangelogById(entryId, actor)
      const list = await listPublicChangelogs({}, actor)
      const listed = list.items.find((e) => e.id === entryId)!
      return [one.linkedPosts, listed.linkedPosts].map((rows) => rows.map((p) => p.id).sort())
    }
    await unprefixed(async () => {
      expect(await linked(ANONYMOUS_ACTOR)).toEqual([[open.postId], [open.postId]])
      expect(await linked(member)).toEqual([
        [gated.postId, open.postId].sort(),
        [gated.postId, open.postId].sort(),
      ])
    })
  })

  it("lists no gated project's collection or article in the help center sitemap", async () => {
    const { Route } = await import('@/routes/hc/sitemap[.]xml')
    const handler = (
      Route as unknown as {
        options: {
          server: { handlers: { GET: (c: { request: Request }) => Promise<Response> } }
        }
      }
    ).options.server.handlers.GET
    const body = await unprefixed(async () =>
      (await handler({ request: new Request('https://p.example.com/hc/sitemap.xml') })).text()
    )
    expect(body).toContain(open.articleSlug)
    expect(body).not.toContain(gated.articleSlug)
    expect(body).not.toContain(gated.categorySlug)
  })

  it('refuses a board that does not say which project it is in', async () => {
    const [board] = await testDb.query.boards.findMany({
      where: (t, { eq }) => eq(t.id, none.boardId),
    })
    const { projectId: _projectId, ...unsaid } = board!
    await unprefixed(async () => {
      expect(canViewBoard(ANONYMOUS_ACTOR, unsaid as never).allowed).toBe(false)
    })
  })

  it("keeps the assistant's public retrieval out of gated projects", async () => {
    const { and } = await import('drizzle-orm')
    const { eq } = await import('drizzle-orm')
    const retrieved = async (ceiling: 'public' | 'team') =>
      (
        await testDb
          .select({ id: posts.id })
          .from(posts)
          .innerJoin(boards, eq(posts.boardId, boards.id))
          .where(and(...postsVisibilityConditions(ceiling)))
      ).map((r) => r.id)
    await unprefixed(async () => {
      expect(await retrieved('public')).not.toContain(gated.postId)
      expect(await retrieved('public')).toContain(open.postId)
      expect(await retrieved('team')).toContain(gated.postId)
    })
  })
})
