/**
 * The project prefix for links built outside the router (emails, in-app
 * notifications, embeds, the sitemap). The router writes the prefix into its
 * own links (lib/shared/project-rewrite.ts); a link composed from a stored
 * board or post has to look the project up.
 *
 * A link without the prefix is never broken: the unprefixed URL still opens
 * the post, just outside the project's chrome. So a failed lookup leaves the
 * link as it was rather than failing the email or notification around it.
 */
import { db, boards, posts, projects, eq, and, isNull } from '@/lib/server/db'
import { getFeatureFlags } from '@/lib/server/domains/settings/settings.service'
import { logger } from '@/lib/server/logger'
import { withProjectPrefix } from '@/lib/shared/project-rewrite'

const log = logger.child({ component: 'project-links' })

/** The slug of the live project a post's board belongs to, or null (also with the flag off). */
export async function projectSlugForPost(postId: string): Promise<string | null> {
  try {
    const flags = await getFeatureFlags()
    if (!flags.multipleProjects) return null
    const rows = await db
      .select({ slug: projects.slug })
      .from(posts)
      .innerJoin(boards, eq(boards.id, posts.boardId))
      .innerJoin(projects, eq(projects.id, boards.projectId))
      .where(and(eq(posts.id, postId as never), isNull(projects.deletedAt)))
      .limit(1)
    return rows[0]?.slug ?? null
  } catch (error) {
    log.warn({ err: error, post_id: postId }, 'project lookup for a link failed; link unprefixed')
    return null
  }
}

/** `path` (a portal path) under the project of `postId`, when it has one. */
export async function withPostProjectPrefix(path: string, postId: string): Promise<string> {
  return withProjectPrefix(path, await projectSlugForPost(postId))
}
