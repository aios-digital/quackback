/**
 * Project scoping, against the real database (rolled back after each test).
 *
 * Two projects, A and B, each with a board, a roadmap, a help center
 * collection, a post and an article. While a request is for project A, every
 * public reader returns A's content only and answers "not found" for B's, by
 * id and by slug. With no project on the request (the URL has no prefix) the
 * reader sees every project the viewer may see and no gated one it may not
 * (default-scope.db.test.ts covers that case in full); with the flag off,
 * everything, as before projects.
 *
 * Inventory of the public readers, and how each is scoped. All of them read
 * the request's project through the central view filters (policy/boards.ts,
 * policy/posts.ts, policy/roadmaps.ts, help-center visibility conditions), so
 * a caller that already honours the viewer's access honours the project too:
 *
 *  boards     listPublicBoardsWithStats, getPublicBoardBySlug, getPublicBoardById
 *             (boardViewFilter / canViewBoard) [tested below]
 *  posts      listPublicPosts, listPublicPostsWithVotesAndAvatars, the feed
 *             facets and search probe (buildPostFilterConditions ->
 *             postViewFilter), getPublicPostDetail and assertPostViewable
 *             (postViewFilter), findSimilarPostsFn (postViewFilter), the
 *             comment and post writers (canViewPost / canCreatePost with the
 *             board's project) [list, feed and detail tested below]
 *  roadmaps   listPublicRoadmaps (roadmapViewFilter), getPublicRoadmapPosts,
 *             getPublicRoadmapColumnsPosts, getPublicRoadmapDateBuckets
 *             (canViewRoadmap + boardViewFilter on the posts) [tested below]
 *  help       listPublicCategories, getPublicCategoryBy{Slug,Id,UrlId},
 *  center     listPublicArticles, listPublicArticlesForCategory(ies),
 *             listPopularPublicArticles, getPublicArticleBy{Slug,Id,UrlId},
 *             searchArticleIdsRanked / hybridSearch, getRelatedArticles, the
 *             widget help list, the AI assistant's retrieval
 *             (helpCenterVisibilityConditions, publicCategoryExistsCondition,
 *             and the category readers' own check) [tested below]
 *  assistant  postsVisibilityConditions (no viewer: a gated project is closed)
 *
 * Left unscoped on purpose: the team's REST (/api/v1) and MCP readers and the
 * admin panel (they administer every project), and the changelog and status
 * entries themselves (not part of a project; a changelog entry's linked posts
 * are limited to the viewer's projects).
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createId } from '@quackback/ids'
import type {
  BoardId,
  KbArticleId,
  KbCategoryId,
  PostId,
  PrincipalId,
  RoadmapId,
  SegmentId,
} from '@quackback/ids'
import {
  boards,
  helpCenterArticles,
  helpCenterCategories,
  posts,
  principal,
  roadmaps,
} from '@/lib/server/db'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'
import { runWithLogContext } from '@/lib/server/log-context'
import { ANONYMOUS_ACTOR, type Actor } from '@/lib/server/policy/types'
import {
  setProjectAccess,
  setRequestProject,
  type ProjectAccess,
  type RequestProject,
} from '@/lib/server/policy/project-scope'

vi.mock('@/lib/server/db', async (original) => ({
  ...(await original<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))

vi.mock('@/lib/server/domains/help-center/help-center-embedding.service', () => ({
  generateKbQueryEmbedding: async () => null,
}))

const { createProject } = await import('../project.service')
const { listPublicBoardsWithStats, getPublicBoardBySlug, getPublicBoardById } =
  await import('../../boards/board.public')
const { listPublicPosts, listPublicPostsWithVotesAndAvatars } =
  await import('../../posts/post.public')
const { getPublicPostDetail } = await import('../../posts/post.public.detail')
const { listPublicRoadmaps } = await import('../../roadmaps/roadmap.service')
const { getPublicRoadmapPosts } = await import('../../roadmaps/roadmap.query')
const helpCenterCategoryService = await import('../../help-center/help-center.category.service')
const helpCenterArticleService = await import('../../help-center/help-center.article.service')
const helpCenterArticleQuery = await import('../../help-center/help-center.article.query')
const { searchArticleIdsRanked } = await import('../../help-center/help-center-search.service')
const { getRelatedArticles } = await import('../../help-center/help-center-related.service')
const { postsVisibilityConditions } = await import('../../assistant/posts-retrieval')

const fixture = await createDbTestFixture({
  probe: async (db) => {
    const { sql } = await import('drizzle-orm')
    await db.execute(sql`SELECT project_id FROM kb_categories LIMIT 0`)
  },
})

const AUTHOR = createId('principal') as PrincipalId

interface Side {
  project: RequestProject
  boardId: BoardId
  boardSlug: string
  roadmapId: RoadmapId
  categoryId: KbCategoryId
  categorySlug: string
  categoryUrlId: number
  postId: PostId
  articleId: KbArticleId
  articleSlug: string
  articleUrlId: number
}

async function seedSide(slug: string): Promise<Side> {
  const project = await createProject({ slug, name: slug.toUpperCase() })
  const boardId = createId('board') as BoardId
  const roadmapId = createId('roadmap') as RoadmapId
  const categoryId = createId('kb_category') as KbCategoryId
  const postId = createId('post') as PostId
  const articleId = createId('kb_article') as KbArticleId

  await testDb
    .insert(boards)
    .values({ id: boardId, slug: `${slug}-ideas`, name: `${slug} ideas`, projectId: project.id })
  await testDb.insert(roadmaps).values({
    id: roadmapId,
    slug: `${slug}-plan`,
    name: `${slug} plan`,
    type: 'date',
    frequency: 'monthly',
    projectId: project.id,
  })
  const [category] = await testDb
    .insert(helpCenterCategories)
    .values({
      id: categoryId,
      slug: `${slug}-guides`,
      name: `${slug} guides`,
      projectId: project.id,
    })
    .returning()
  await testDb.insert(posts).values({
    id: postId,
    boardId,
    title: `${slug} unique idea`,
    content: 'body',
    principalId: AUTHOR,
  })
  const [article] = await testDb
    .insert(helpCenterArticles)
    .values({
      id: articleId,
      categoryId,
      slug: `${slug}-how-to`,
      title: `${slug} how to`,
      content: 'widgets '.repeat(40),
      principalId: AUTHOR,
      publishedAt: new Date(Date.now() - 60_000),
    })
    .returning()

  return {
    project: { id: project.id, slug: project.slug, segmentId: null },
    boardId,
    boardSlug: `${slug}-ideas`,
    roadmapId,
    categoryId,
    categorySlug: `${slug}-guides`,
    categoryUrlId: category.urlId,
    postId,
    articleId,
    articleSlug: `${slug}-how-to`,
    articleUrlId: article.urlId,
  }
}

/** The flag on, with no project gated. */
const OPEN: ProjectAccess = { enabled: true, projects: [] }

/** Run `fn` as a request for `project` (or for none), under `access`. */
function inProject<T>(
  project: RequestProject | null,
  fn: () => Promise<T>,
  access: ProjectAccess = OPEN
): Promise<T> {
  return runWithLogContext({ request_id: 'scoping-test' }, async () => {
    setProjectAccess(access)
    setRequestProject(project)
    return fn()
  })
}

const visitor: Actor = ANONYMOUS_ACTOR

describe.skipIf(!fixture.available)('project scoping of the public readers', () => {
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

  describe('boards and posts', () => {
    it("lists only the project's boards, and counts only its posts", async () => {
      const boardsOfA = await inProject(a.project, () => listPublicBoardsWithStats(visitor))
      expect(boardsOfA.map((x) => x.id)).toEqual([a.boardId])
      expect(boardsOfA[0]?.postCount).toBe(1)
    })

    it('finds a board of the other project by neither slug nor id', async () => {
      await inProject(a.project, async () => {
        expect((await getPublicBoardBySlug(a.boardSlug, visitor))?.id).toBe(a.boardId)
        expect(await getPublicBoardBySlug(b.boardSlug, visitor)).toBeNull()
        expect(await getPublicBoardById(b.boardId, visitor)).toBeNull()
      })
    })

    it("lists only the project's posts, in both feed readers", async () => {
      await inProject(a.project, async () => {
        const feed = await listPublicPosts({ actor: visitor })
        expect(feed.items.map((p) => p.id)).toEqual([a.postId])
        const withVotes = await listPublicPostsWithVotesAndAvatars({ actor: visitor })
        expect(withVotes.items.map((p) => p.id)).toEqual([a.postId])
        // Asking for the other project's board by slug finds nothing.
        const other = await listPublicPosts({ actor: visitor, boardSlug: b.boardSlug })
        expect(other.items).toEqual([])
      })
    })

    it('answers not found for a post of the other project, by id', async () => {
      await inProject(a.project, async () => {
        expect((await getPublicPostDetail(a.postId, visitor))?.id).toBe(a.postId)
        expect(await getPublicPostDetail(b.postId, visitor)).toBeNull()
      })
    })
  })

  describe('roadmaps', () => {
    it("lists only the project's roadmaps and refuses the other's", async () => {
      await inProject(a.project, async () => {
        const list = await listPublicRoadmaps(visitor)
        expect(list.map((r) => r.id)).toEqual([a.roadmapId])
        await expect(getPublicRoadmapPosts(a.roadmapId, {}, visitor)).resolves.toBeTruthy()
        await expect(getPublicRoadmapPosts(b.roadmapId, {}, visitor)).rejects.toMatchObject({
          code: 'ROADMAP_NOT_FOUND',
        })
      })
    })

    it('a roadmap shows no post of a board of another project', async () => {
      // A's roadmap is not curated by board, so without the board scope it
      // would list every board's posts.
      await inProject(a.project, async () => {
        const result = await getPublicRoadmapPosts(a.roadmapId, {}, visitor)
        expect(result.items.map((i) => i.id)).toEqual([a.postId])
      })
    })
  })

  describe('help center', () => {
    it("lists only the project's collections and articles", async () => {
      await inProject(a.project, async () => {
        const categories = await helpCenterCategoryService.listPublicCategories(visitor)
        expect(categories.map((c) => c.id)).toEqual([a.categoryId])
        const articles = await helpCenterArticleQuery.listPublicArticles({}, visitor)
        expect(articles.items.map((x) => x.id)).toEqual([a.articleId])
        const popular = await helpCenterArticleQuery.listPopularPublicArticles(10, visitor)
        expect(popular.map((x) => x.id)).toEqual([a.articleId])
        const inOwn = await helpCenterArticleQuery.listPublicArticlesForCategory(
          a.categoryId,
          visitor
        )
        expect(inOwn.map((x) => x.id)).toEqual([a.articleId])
        const inOther = await helpCenterArticleQuery.listPublicArticlesForCategory(
          b.categoryId,
          visitor
        )
        expect(inOther).toEqual([])
      })
    })

    it("answers not found for the other project's collection and article, by slug, id and url id", async () => {
      await inProject(a.project, async () => {
        await expect(
          helpCenterCategoryService.getPublicCategoryBySlug(a.categorySlug, visitor)
        ).resolves.toBeTruthy()
        await expect(
          helpCenterCategoryService.getPublicCategoryBySlug(b.categorySlug, visitor)
        ).rejects.toMatchObject({ code: 'CATEGORY_NOT_FOUND' })
        await expect(
          helpCenterCategoryService.getPublicCategoryById(b.categoryId, visitor)
        ).rejects.toMatchObject({ code: 'CATEGORY_NOT_FOUND' })
        await expect(
          helpCenterCategoryService.getPublicCategoryByUrlId(b.categoryUrlId, visitor)
        ).rejects.toMatchObject({ code: 'CATEGORY_NOT_FOUND' })

        await expect(
          helpCenterArticleService.getPublicArticleBySlug(b.articleSlug, visitor)
        ).rejects.toMatchObject({ code: 'ARTICLE_NOT_FOUND' })
        await expect(
          helpCenterArticleService.getPublicArticleById(b.articleId, visitor)
        ).rejects.toMatchObject({ code: 'ARTICLE_NOT_FOUND' })
        await expect(
          helpCenterArticleService.getPublicArticleByUrlId(b.articleUrlId, visitor)
        ).rejects.toMatchObject({ code: 'ARTICLE_NOT_FOUND' })
        await expect(
          helpCenterArticleService.getPublicArticleBySlug(a.articleSlug, visitor)
        ).resolves.toBeTruthy()
      })
    })

    it('search and related articles stay inside the project', async () => {
      await inProject(a.project, async () => {
        const hits = await searchArticleIdsRanked('widgets', {
          audience: 'public',
          viewer: visitor,
        })
        expect(hits).toContain(a.articleId)
        expect(hits).not.toContain(b.articleId)
        const related = await getRelatedArticles(a.articleId, 4, visitor)
        expect(related.map((r) => r.id)).not.toContain(b.articleId)
      })
    })
  })

  /** Both apps, neither gated unless `segmentA` says so. */
  const access = (segmentA: string | null = null): ProjectAccess => ({
    enabled: true,
    projects: [
      { id: a.project.id, segmentId: segmentA },
      { id: b.project.id, segmentId: null },
    ],
  })

  describe('with no project on the request', () => {
    it.each([
      ['the flag off', () => ({ enabled: false, projects: [] })],
      ['no project gated', () => access()],
    ])('every reader returns everything with %s', async (_label, current) => {
      const run = async () => {
        const boardIds = (await listPublicBoardsWithStats(visitor)).map((x) => x.id)
        expect(boardIds).toEqual(expect.arrayContaining([a.boardId, b.boardId]))
        expect((await getPublicBoardBySlug(b.boardSlug, visitor))?.id).toBe(b.boardId)
        const feed = (await listPublicPosts({ actor: visitor })).items.map((p) => p.id)
        expect(feed).toEqual(expect.arrayContaining([a.postId, b.postId]))
        expect((await getPublicPostDetail(b.postId, visitor))?.id).toBe(b.postId)
        const roadmapIds = (await listPublicRoadmaps(visitor)).map((r) => r.id)
        expect(roadmapIds).toEqual(expect.arrayContaining([a.roadmapId, b.roadmapId]))
        const categories = (await helpCenterCategoryService.listPublicCategories(visitor)).map(
          (c) => c.id
        )
        expect(categories).toEqual(expect.arrayContaining([a.categoryId, b.categoryId]))
        await expect(
          helpCenterArticleService.getPublicArticleById(b.articleId, visitor)
        ).resolves.toBeTruthy()
      }
      await inProject(null, run, current())
    })

    it('a call outside any request scope sees no project content', async () => {
      expect(await listPublicBoardsWithStats(visitor)).toEqual([])
    })
  })

  it("the assistant's retrieval adds the project to its post conditions", async () => {
    const without = await inProject(null, async () => postsVisibilityConditions('public').length, {
      enabled: false,
      projects: [],
    })
    const scoped = await inProject(
      a.project,
      async () => postsVisibilityConditions('public').length
    )
    expect(scoped).toBe(without + 1)
  })

  describe("a project's access gate (segmentId)", () => {
    const SEGMENT = createId('segment') as SegmentId
    const paid: Actor = {
      principalId: createId('principal') as PrincipalId,
      role: 'user',
      principalType: 'user',
      segmentIds: new Set([SEGMENT]),
      permissions: new Set(),
    }
    // Signed in, but no longer in the segment (the subscription lapsed).
    const lapsed: Actor = { ...paid, segmentIds: new Set() }
    const team: Actor = { ...paid, role: 'admin' }

    const gated = () => ({ ...a.project, segmentId: SEGMENT as string })

    async function seenBy(actor: Actor) {
      const read = async () => ({
        boards: (await listPublicBoardsWithStats(actor)).map((x) => x.id),
        post: (await getPublicPostDetail(a.postId, actor))?.id ?? null,
        feed: (await listPublicPosts({ actor })).items.map((p) => p.id),
        roadmaps: (await listPublicRoadmaps(actor)).map((r) => r.id),
        categories: (await helpCenterCategoryService.listPublicCategories(actor)).map((c) => c.id),
        article: await helpCenterArticleService
          .getPublicArticleBySlug(a.articleSlug, actor)
          .then((x) => x.id)
          .catch(() => null),
        board: (await getPublicBoardBySlug(a.boardSlug, actor))?.id ?? null,
        assistantPostConditions: postsVisibilityConditions('public').length,
      })
      return inProject(gated(), read, access(SEGMENT))
    }

    it('shows a paid member the whole project', async () => {
      const seen = await seenBy(paid)
      expect(seen.boards).toEqual([a.boardId])
      expect(seen.post).toBe(a.postId)
      expect(seen.feed).toEqual([a.postId])
      expect(seen.roadmaps).toEqual([a.roadmapId])
      expect(seen.categories).toEqual([a.categoryId])
      expect(seen.article).toBe(a.articleId)
      expect(seen.board).toBe(a.boardId)
    })

    it.each([
      ['a member whose segment lapsed', lapsed],
      ['a signed-out visitor', ANONYMOUS_ACTOR],
    ])('hides every reader from %s', async (_label, actor) => {
      const seen = await seenBy(actor)
      expect(seen.boards).toEqual([])
      expect(seen.post).toBeNull()
      expect(seen.feed).toEqual([])
      expect(seen.roadmaps).toEqual([])
      expect(seen.categories).toEqual([])
      expect(seen.article).toBeNull()
      expect(seen.board).toBeNull()
    })

    it('lets the team see it, as the segment gates elsewhere do', async () => {
      const seen = await seenBy(team)
      expect(seen.boards).toEqual([a.boardId])
      expect(seen.post).toBe(a.postId)
    })

    it('closes the assistant retrieval to a project it cannot test the gate for', async () => {
      const open = await inProject(a.project, async () => postsVisibilityConditions('public'))
      const closed = await inProject(gated(), async () => postsVisibilityConditions('public'))
      expect(closed.length).toBe(open.length)
      expect(closed).not.toEqual(open)
    })

    it('gates a request with no project too, and not the other project', async () => {
      await inProject(b.project, async () => {
        expect((await listPublicBoardsWithStats(ANONYMOUS_ACTOR)).map((x) => x.id)).toEqual([
          b.boardId,
        ])
      })
      await inProject(
        null,
        async () => {
          expect((await listPublicBoardsWithStats(ANONYMOUS_ACTOR)).map((x) => x.id)).toEqual([
            b.boardId,
          ])
          expect(await getPublicPostDetail(a.postId, ANONYMOUS_ACTOR)).toBeNull()
          expect((await listPublicBoardsWithStats(paid)).length).toBe(2)
        },
        access(SEGMENT)
      )
    })
  })
})
