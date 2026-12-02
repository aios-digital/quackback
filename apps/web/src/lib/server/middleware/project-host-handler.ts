/**
 * Projects at `/<slug>/...` (see lib/shared/project-rewrite.ts). The framework
 * binding is project-host.ts; this is the server-only part.
 *
 * Runs after workspace resolution, so the settings and the project rows are the
 * workspace's. It names the request's project from
 *
 *  - the first path segment of a page request (`/tajer-pro/b/x/posts/1`), when
 *    that segment is not a route of the app (reserved) and the
 *    `multipleProjects` flag is on and a live project has that slug;
 *  - the `x-project-slug` header on a server function call or an API request
 *    under /api/widget, which do not carry the page's path. The header only
 *    narrows what the caller sees to a project's content (the project's own
 *    access gate still applies), so it needs no more trust than the path.
 *
 * and records it on the request (policy/project-scope.ts) and tells the app
 * through the request context, where the router's rewrite reads it. Everything
 * else (flag off, no prefix, a reserved or unknown first segment) passes
 * through untouched, so existing URLs keep working.
 */
import { getProjectBySlug } from '@/lib/server/domains/projects/project.service'
import { getFeatureFlags } from '@/lib/server/domains/settings/settings.service'
import { loadProjectAccess } from '@/lib/server/domains/projects/project.access'
import { setRequestProject, type RequestProject } from '@/lib/server/policy/project-scope'
import { PROJECT_SLUG_HEADER } from '@/lib/shared/project-rewrite'
import { isReservedProjectSlug, isValidProjectSlug } from '@/lib/shared/project-slug'

/** What this middleware tells the app about the request. */
export interface ProjectHostContext {
  /** The request's project: its prefix is stripped before routing and written into links. */
  projectSlug?: string
}

const HEADER_CARRIERS = ['/_serverFn/', '/api/widget/']
const NOT_A_PROJECT_PAGE_PREFIXES = ['/api/', '/_serverFn/', '/assets/', '/.well-known/']

function candidateSlug(request: Request, pathname: string): string | null {
  if (HEADER_CARRIERS.some((prefix) => pathname.startsWith(prefix))) {
    return request.headers.get(PROJECT_SLUG_HEADER)
  }
  if (NOT_A_PROJECT_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return null
  return pathname.split('/')[1] || null
}

/**
 * The project a slug names, as the request records it; null when the flag is
 * off or no live project has that slug (an unknown slug is simply not a
 * project, so the URL falls through as it always did).
 */
async function resolveRequestProject(slug: string): Promise<RequestProject | null> {
  const flags = await getFeatureFlags()
  if (!flags.multipleProjects) return null
  const project = await getProjectBySlug(slug)
  if (!project) return null
  return { id: project.id, slug: project.slug, segmentId: project.segmentId ?? null }
}

interface NextResult {
  response?: Response
}

export async function handleProjectHost<T extends NextResult>({
  request,
  next,
}: {
  request: Request
  next: (opts?: { context: ProjectHostContext }) => Promise<T>
}): Promise<T> {
  const { pathname } = new URL(request.url)
  // Every request that can read content, named project or not: the filters
  // refuse project content until this has run. A health probe reads none.
  if (!pathname.startsWith('/api/health') && !pathname.startsWith('/assets/')) {
    await loadProjectAccess()
  }
  const slug = candidateSlug(request, pathname)
  if (!slug || !isValidProjectSlug(slug) || isReservedProjectSlug(slug)) return next()

  const project = await resolveRequestProject(slug)
  if (!project) return next()

  setRequestProject(project)
  return next({ context: { projectSlug: project.slug } })
}
