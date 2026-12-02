import { createServerFn } from '@tanstack/react-start'
import type { VisibleProject } from '@/lib/server/domains/projects/project.visible'

/** What the portal shows about projects to this viewer (see fetchPortalProjects). */
export interface PortalProjects {
  /** The visible projects, in display order. Empty with the multipleProjects flag off. */
  projects: VisibleProject[]
  /** The project this request is for, when the viewer may see it. */
  current: Pick<VisibleProject, 'slug' | 'name' | 'description'> | null
  /** The request is for a gated project the viewer is outside of. */
  denied: boolean
}

/**
 * Public (portal-visible): the projects the viewer may switch between and the
 * one the page is for. A gated project is listed only to its segment's members
 * and to teammates, and a viewer outside the one the page is for gets
 * `denied` and none of its name or description. A private portal's gate
 * answers first, as for the other portal reads.
 */
export const fetchPortalProjects = createServerFn({ method: 'GET' }).handler(
  async (): Promise<PortalProjects> => {
    const empty: PortalProjects = { projects: [], current: null, denied: false }
    const { resolvePortalAccessForRequest } = await import('./portal-access')
    const access = await resolvePortalAccessForRequest()
    if (!access.granted) return empty

    const [{ getOptionalAuth, policyActorFromAuth }, { listVisibleProjects }] = await Promise.all([
      import('./auth-helpers'),
      import('@/lib/server/domains/projects/project.visible'),
    ])
    const actor = await policyActorFromAuth(await getOptionalAuth())
    const projects = await listVisibleProjects(actor)

    const { getCurrentProject } = await import('@/lib/server/domains/projects/current-project')
    const { projectGateAllows } = await import('@/lib/server/policy/project-scope')
    const project = await getCurrentProject()
    if (!project) return { ...empty, projects }
    if (!projectGateAllows(actor)) return { ...empty, projects, denied: true }
    return {
      projects,
      current: { slug: project.slug, name: project.name, description: project.description },
      denied: false,
    }
  }
)
