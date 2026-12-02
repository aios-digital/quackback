/**
 * Resolve, once per unit of work, what the project gate needs to know: whether
 * `multipleProjects` is on, and which live project is behind which segment.
 * The view filters are synchronous and read the answer from the request scope
 * (policy/project-scope.ts), so it is loaded ahead of them: by the request
 * middleware for every request, and by the job runner for every job.
 *
 * A failed load records nothing, and an unrecorded scope is closed: a non-team
 * viewer then sees only content that belongs to no project.
 */
import { logger } from '@/lib/server/logger'
import { getFeatureFlags } from '@/lib/server/domains/settings/settings.service'
import { setProjectAccess } from '@/lib/server/policy/project-scope'
import { listProjects } from './project.service'

const log = logger.child({ component: 'project-access' })

export async function loadProjectAccess(): Promise<void> {
  try {
    const flags = await getFeatureFlags()
    if (!flags.multipleProjects) {
      setProjectAccess({ enabled: false, projects: [] })
      return
    }
    const projects = await listProjects()
    setProjectAccess({
      enabled: true,
      projects: projects.map(({ id, segmentId }) => ({ id, segmentId: segmentId ?? null })),
    })
  } catch (error) {
    log.warn({ err: error }, 'project access not resolved; project content stays closed')
  }
}
