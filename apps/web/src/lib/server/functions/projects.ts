import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { ProjectId, SegmentId } from '@quackback/ids'
import { assertAnyPermission, requireAuth } from './auth-helpers'
import { PERMISSIONS } from '@/lib/shared/permissions'
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from '@/lib/server/domains/projects/project.service'
import type { Project } from '@/lib/server/domains/projects/project.types'

const projectFields = {
  slug: z.string().max(100),
  name: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  segmentId: z.string().nullable().optional(),
  position: z.number().int().min(0).optional(),
}

const createProjectSchema = z.object(projectFields)

const updateProjectSchema = z.object({
  id: z.string().min(1),
  slug: projectFields.slug.optional(),
  name: projectFields.name.optional(),
  description: projectFields.description,
  segmentId: projectFields.segmentId,
  position: projectFields.position,
})

const deleteProjectSchema = z.object({ id: z.string().min(1) })

/** The teammates who assign a board, roadmap or collection to a project read the list too. */
const PROJECT_READERS = [
  PERMISSIONS.SETTINGS_MANAGE,
  PERMISSIONS.BOARD_MANAGE,
  PERMISSIONS.ROADMAP_MANAGE,
  PERMISSIONS.HELP_CENTER_MANAGE,
] as const

function serializeProject(project: Project) {
  return {
    id: String(project.id),
    slug: project.slug,
    name: project.name,
    description: project.description,
    segmentId: project.segmentId ? String(project.segmentId) : null,
    position: project.position,
    isDefault: project.isDefault,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  }
}

export type ProjectSummary = ReturnType<typeof serializeProject>

export const listProjectsFn = createServerFn({ method: 'GET' }).handler(async () => {
  assertAnyPermission(await requireAuth(), PROJECT_READERS)
  return (await listProjects()).map(serializeProject)
})

export const createProjectFn = createServerFn({ method: 'POST' })
  .validator(createProjectSchema)
  .handler(async ({ data }) => {
    await requireAuth({ permission: PERMISSIONS.SETTINGS_MANAGE })
    return serializeProject(
      await createProject({ ...data, segmentId: data.segmentId as SegmentId | null | undefined })
    )
  })

export const updateProjectFn = createServerFn({ method: 'POST' })
  .validator(updateProjectSchema)
  .handler(async ({ data }) => {
    await requireAuth({ permission: PERMISSIONS.SETTINGS_MANAGE })
    const { id, ...changes } = data
    return serializeProject(
      await updateProject(id as ProjectId, {
        ...changes,
        segmentId: changes.segmentId as SegmentId | null | undefined,
      })
    )
  })

export const deleteProjectFn = createServerFn({ method: 'POST' })
  .validator(deleteProjectSchema)
  .handler(async ({ data }) => {
    await requireAuth({ permission: PERMISSIONS.SETTINGS_MANAGE })
    await deleteProject(data.id as ProjectId)
    return { id: data.id }
  })
