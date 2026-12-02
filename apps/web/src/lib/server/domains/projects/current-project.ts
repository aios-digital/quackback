/**
 * The project the current request is for.
 *
 * Resolved once by the request middleware (middleware/project-host-handler.ts)
 * from the URL's `/<slug>/` prefix (or, on server function calls and the
 * widget API, the slug the browser sends), and recorded on the request
 * (policy/project-scope.ts) where the portal's view filters read it.
 *
 * Null whenever the portal is not showing one project: the `multipleProjects`
 * flag is off, the URL has no project prefix, the slug names no live project,
 * or the code runs outside a request (jobs, the admin panel).
 */
import { memoizePerRequest } from '@/lib/server/request-memo'
import { getRequestProject } from '@/lib/server/policy/project-scope'
import type { ProjectId } from '@quackback/ids'
import { getProjectById } from './project.service'
import type { Project } from './project.types'

/** The current request's project row, or null (see the module note). */
export async function getCurrentProject(): Promise<Project | null> {
  const requested = getRequestProject()
  if (!requested) return null
  return memoizePerRequest('project:current', () => getProjectById(requested.id as ProjectId))
}
