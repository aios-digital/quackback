/**
 * The projects a viewer sees in the portal's switcher and project chooser.
 *
 * A gated project (one with a segment) is listed only to members of that
 * segment and to teammates, the same rule that empties its content for
 * everyone else (policy/project-scope.ts). The gate itself, and any other
 * field the page does not need, is never returned.
 */
import {
  db,
  boards,
  roadmaps,
  helpCenterCategories,
  and,
  isNull,
  isNotNull,
  inArray,
} from '@/lib/server/db'
import { getFeatureFlags } from '@/lib/server/domains/settings/settings.service'
import { segmentGateAllows } from '@/lib/server/policy/segment-gate'
import type { Actor } from '@/lib/server/policy/types'
import { listProjects } from './project.service'

/** Which of a project's sections have anything assigned to them. */
export interface ProjectSections {
  boards: boolean
  roadmap: boolean
  helpCenter: boolean
}

export interface VisibleProject {
  id: string
  slug: string
  name: string
  description: string | null
  sections: ProjectSections
}

/** Live projects `actor` may see, in display order; none while the flag is off. */
export async function listVisibleProjects(actor: Actor): Promise<VisibleProject[]> {
  const flags = await getFeatureFlags()
  if (!flags.multipleProjects) return []

  const visible = (await listProjects()).filter(
    (project) => !project.segmentId || segmentGateAllows(actor, [project.segmentId])
  )
  if (visible.length === 0) return []
  const ids = visible.map((project) => project.id)

  const [withBoards, withRoadmaps, withCategories] = await Promise.all([
    db
      .selectDistinct({ id: boards.projectId })
      .from(boards)
      .where(
        and(isNotNull(boards.projectId), isNull(boards.deletedAt), inArray(boards.projectId, ids))
      ),
    db
      .selectDistinct({ id: roadmaps.projectId })
      .from(roadmaps)
      .where(
        and(
          isNotNull(roadmaps.projectId),
          isNull(roadmaps.deletedAt),
          inArray(roadmaps.projectId, ids)
        )
      ),
    db
      .selectDistinct({ id: helpCenterCategories.projectId })
      .from(helpCenterCategories)
      .where(
        and(
          isNotNull(helpCenterCategories.projectId),
          isNull(helpCenterCategories.deletedAt),
          inArray(helpCenterCategories.projectId, ids)
        )
      ),
  ])
  const boardIds = new Set(withBoards.map((row) => row.id))
  const roadmapIds = new Set(withRoadmaps.map((row) => row.id))
  const categoryIds = new Set(withCategories.map((row) => row.id))

  return visible.map((project) => ({
    id: project.id,
    slug: project.slug,
    name: project.name,
    description: project.description,
    sections: {
      boards: boardIds.has(project.id),
      roadmap: roadmapIds.has(project.id),
      helpCenter: categoryIds.has(project.id),
    },
  }))
}
