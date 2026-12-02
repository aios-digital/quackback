/**
 * The project prefix of links composed from a stored post (emails and in-app
 * notifications, embeds): a post of a project's board is linked under the
 * project; with the flag off, a board without a project or a deleted project
 * the link stays as it was, and a failed lookup never throws.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createId } from '@quackback/ids'
import type { BoardId, PostId, PrincipalId } from '@quackback/ids'
import {
  boards,
  helpCenterArticles,
  helpCenterCategories,
  helpCenterRedirectRules,
  posts,
  principal,
} from '@/lib/server/db'
import { allOnPrimary } from '@/lib/shared/section-links'
import { buildPostUrl } from '@/lib/server/integrations/message-utils'
import { createDbTestFixture, testDb } from '@/lib/server/__tests__/db-test-fixture'

const state = vi.hoisted(() => ({ flagOn: true }))

vi.mock('@/lib/server/db', async (original) => ({
  ...(await original<typeof import('@/lib/server/db')>()),
  db: (await import('@/lib/server/__tests__/db-test-fixture')).testDb,
}))
vi.mock('@/lib/server/domains/settings/settings.service', () => ({
  getFeatureFlags: async () => ({ multipleProjects: state.flagOn }),
}))

const { createProject } = await import('../project.service')
const { projectSlugForPost, withPostProjectPrefix, postLinks, projectSlugForCategory } =
  await import('@/lib/server/project-links')
const { resolveRedirectRule } = await import('../../help-center/help-center-redirect-rules.service')

const fixture = await createDbTestFixture({
  probe: async (db) => {
    const { sql } = await import('drizzle-orm')
    await db.execute(sql`SELECT project_id FROM boards LIMIT 0`)
  },
})

const AUTHOR = createId('principal') as PrincipalId

async function postOn(boardProjectId: string | null): Promise<PostId> {
  const boardId = createId('board') as BoardId
  const postId = createId('post') as PostId
  await testDb.insert(boards).values({
    id: boardId,
    slug: `board-${boardId}`,
    name: 'Ideas',
    projectId: boardProjectId as never,
  })
  await testDb
    .insert(posts)
    .values({ id: postId, boardId, title: 't', content: 'c', principalId: AUTHOR })
  return postId
}

describe.skipIf(!fixture.available)('links of posts under their project', () => {
  beforeEach(async () => {
    state.flagOn = true
    await fixture.begin()
    await testDb.insert(principal).values({ id: AUTHOR, createdAt: new Date() })
  })
  afterEach(fixture.rollback)
  afterAll(fixture.close)

  it('prefixes the link of a post on a project board', async () => {
    const project = await createProject({ slug: 'tajer-pro', name: 'Tajer Pro' })
    const postId = await postOn(project.id)
    expect(await projectSlugForPost(postId)).toBe('tajer-pro')
    expect(await withPostProjectPrefix('/b/ideas/posts/x', postId)).toBe(
      '/tajer-pro/b/ideas/posts/x'
    )
  })

  it('leaves the link alone for a board with no project, a deleted project and the flag off', async () => {
    const plain = await postOn(null)
    expect(await withPostProjectPrefix('/b/ideas/posts/x', plain)).toBe('/b/ideas/posts/x')

    const project = await createProject({ slug: 'old-app', name: 'Old' })
    const onProject = await postOn(project.id)
    state.flagOn = false
    expect(await projectSlugForPost(onProject)).toBeNull()
    state.flagOn = true
    const { projects, eq } = await import('@/lib/server/db')
    await testDb.update(projects).set({ deletedAt: new Date() }).where(eq(projects.id, project.id))
    expect(await projectSlugForPost(onProject)).toBeNull()
  })

  it("builds an email or webhook link under each post's own project", async () => {
    const project = await createProject({ slug: 'tajer-pro', name: 'Tajer Pro' })
    const onProject = await postOn(project.id)
    const plain = await postOn(null)
    const origins = allOnPrimary('https://p.example.com')
    const links = await postLinks(origins, onProject, plain)
    expect(buildPostUrl(links, 'ideas', onProject)).toBe(
      `https://p.example.com/tajer-pro/b/ideas/posts/${onProject}`
    )
    expect(buildPostUrl(links, 'ideas', plain)).toBe(`https://p.example.com/b/ideas/posts/${plain}`)
    state.flagOn = false
    expect(await postLinks(origins, onProject)).toEqual(origins)
  })

  it("redirects an old help center path into the target's project", async () => {
    const project = await createProject({ slug: 'tajer-pro', name: 'Tajer Pro' })
    const categoryId = createId('kb_category')
    const articleId = createId('kb_article')
    await testDb
      .insert(helpCenterCategories)
      .values({ id: categoryId, slug: 'tp-guides', name: 'G', projectId: project.id })
    await testDb.insert(helpCenterArticles).values({
      id: articleId,
      categoryId,
      slug: 'tp-start',
      title: 'Start',
      content: 'c',
      principalId: AUTHOR,
      publishedAt: new Date(Date.now() - 60_000),
    })
    await testDb.insert(helpCenterRedirectRules).values([
      { path: '/hc/old-article', targetType: 'article', targetId: articleId },
      { path: '/hc/old-category', targetType: 'category', targetId: categoryId },
    ])
    expect(await projectSlugForCategory('tp-guides')).toBe('tajer-pro')
    expect(await resolveRedirectRule('/hc/old-article')).toBe(
      '/tajer-pro/hc/articles/tp-guides/tp-start'
    )
    expect(await resolveRedirectRule('/hc/old-category')).toBe('/tajer-pro/hc/categories/tp-guides')
  })

  it('does not throw for a post that does not exist', async () => {
    expect(await projectSlugForPost(createId('post'))).toBeNull()
  })
})
