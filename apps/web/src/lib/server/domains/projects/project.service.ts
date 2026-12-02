/**
 * ProjectService - the projects of a multi-project portal.
 *
 * A project groups the boards, roadmaps and help center collections of one
 * app. Only the admin screens and the server functions behind them write
 * here; nothing reads a project unless the `multipleProjects` flag is on.
 */

import {
  db,
  projects,
  boards,
  roadmaps,
  helpCenterCategories,
  segments,
  eq,
  and,
  asc,
  isNull,
  sql,
  type Database,
} from '@/lib/server/db'
import type { ProjectId, SegmentId } from '@quackback/ids'
import { ConflictError, NotFoundError, ValidationError } from '@/lib/shared/errors'
import { PROJECT_SLUG_MAX_LENGTH, isReservedProjectSlug, isValidProjectSlug } from './project.slug'
import type { CreateProjectInput, Project, UpdateProjectInput } from './project.types'

export { isReservedProjectSlug } from './project.slug'

const NAME_MAX_LENGTH = 100
const DESCRIPTION_MAX_LENGTH = 500

function checkName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new ValidationError('VALIDATION_ERROR', 'Project name is required')
  if (trimmed.length > NAME_MAX_LENGTH) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      `Project name must be ${NAME_MAX_LENGTH} characters or less`
    )
  }
  return trimmed
}

function checkDescription(description: string | null | undefined): string | null {
  const trimmed = description?.trim() || null
  if (trimmed && trimmed.length > DESCRIPTION_MAX_LENGTH) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      `Description must be ${DESCRIPTION_MAX_LENGTH} characters or less`
    )
  }
  return trimmed
}

/** The slug as stored: trimmed, and it must be well-formed and not a route of the app. */
function checkSlug(slug: string): string {
  const trimmed = slug.trim()
  if (!isValidProjectSlug(trimmed)) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      `Slug must be 2 to ${PROJECT_SLUG_MAX_LENGTH} characters: lowercase letters, digits and single hyphens`
    )
  }
  if (isReservedProjectSlug(trimmed)) {
    throw new ValidationError('VALIDATION_ERROR', `"${trimmed}" is reserved for the app itself`)
  }
  return trimmed
}

async function assertSlugFree(slug: string, exceptId?: ProjectId): Promise<void> {
  const existing = await db.query.projects.findFirst({
    where: and(eq(projects.slug, slug), isNull(projects.deletedAt)),
    columns: { id: true },
  })
  if (existing && existing.id !== exceptId) {
    throw new ConflictError('DUPLICATE_SLUG', `A project with slug "${slug}" already exists`)
  }
}

async function assertSegmentExists(segmentId: SegmentId): Promise<void> {
  const segment = await db.query.segments.findFirst({
    where: and(eq(segments.id, segmentId), isNull(segments.deletedAt)),
    columns: { id: true },
  })
  if (!segment) throw new ValidationError('VALIDATION_ERROR', 'Unknown segment')
}

/** Live projects in display order. */
export async function listProjects(): Promise<Project[]> {
  return db
    .select()
    .from(projects)
    .where(isNull(projects.deletedAt))
    .orderBy(asc(projects.position), asc(projects.createdAt))
}

export async function getProjectBySlug(slug: string): Promise<Project | null> {
  const project = await db.query.projects.findFirst({
    where: and(eq(projects.slug, slug), isNull(projects.deletedAt)),
  })
  return project ?? null
}

export async function getProjectById(id: ProjectId): Promise<Project | null> {
  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, id), isNull(projects.deletedAt)),
  })
  return project ?? null
}

export async function createProject(input: CreateProjectInput): Promise<Project> {
  const slug = checkSlug(input.slug)
  const name = checkName(input.name)
  const description = checkDescription(input.description)
  await assertSlugFree(slug)
  if (input.segmentId) await assertSegmentExists(input.segmentId)

  let position = input.position
  if (position === undefined) {
    const [row] = await db
      .select({ next: sql<number>`coalesce(max(${projects.position}), -1) + 1` })
      .from(projects)
      .where(isNull(projects.deletedAt))
    position = row?.next ?? 0
  }

  const [project] = await db
    .insert(projects)
    .values({ slug, name, description, segmentId: input.segmentId ?? null, position })
    .returning()
  return project
}

export async function updateProject(id: ProjectId, input: UpdateProjectInput): Promise<Project> {
  const existing = await getProjectById(id)
  if (!existing) throw new NotFoundError('PROJECT_NOT_FOUND', `Project ${id} not found`)

  const changes: Partial<typeof projects.$inferInsert> = { updatedAt: new Date() }
  if (input.slug !== undefined) {
    const slug = checkSlug(input.slug)
    if (slug !== existing.slug) await assertSlugFree(slug, id)
    changes.slug = slug
  }
  if (input.name !== undefined) changes.name = checkName(input.name)
  if (input.description !== undefined) changes.description = checkDescription(input.description)
  if (input.segmentId !== undefined) {
    if (input.segmentId) await assertSegmentExists(input.segmentId)
    changes.segmentId = input.segmentId
  }
  if (input.position !== undefined) changes.position = input.position

  const [project] = await db
    .update(projects)
    .set(changes)
    .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
    .returning()
  if (!project) throw new NotFoundError('PROJECT_NOT_FOUND', `Project ${id} not found`)
  return project
}

/** "2 boards, 1 roadmap" for what still points at a project, or '' for nothing. */
async function assignedContent(tx: Database, id: ProjectId): Promise<string> {
  const kinds = [
    { table: boards, noun: 'board', plural: 'boards' },
    { table: roadmaps, noun: 'roadmap', plural: 'roadmaps' },
    { table: helpCenterCategories, noun: 'collection', plural: 'collections' },
  ] as const
  const parts: string[] = []
  for (const { table, noun, plural } of kinds) {
    const [row] = await tx
      .select({ total: sql<number>`count(*)::int` })
      .from(table)
      .where(and(eq(table.projectId, id), isNull(table.deletedAt)))
    const total = row?.total ?? 0
    if (total > 0) parts.push(`${total} ${total === 1 ? noun : plural}`)
  }
  return parts.join(', ')
}

/**
 * Soft delete. The row stays (so ids in old links resolve to "not found", not
 * to another project) and its slug is freed. Refused while anything live is
 * still assigned: releasing it would publish a gated project's content. Deleted
 * rows keep their pointer, so restoring one does not publish it either.
 */
export async function deleteProject(id: ProjectId): Promise<void> {
  await db.transaction(async (tx: Database) => {
    const [deleted] = await tx
      .update(projects)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
      .returning({ id: projects.id })
    if (!deleted) throw new NotFoundError('PROJECT_NOT_FOUND', `Project ${id} not found`)

    // Thrown inside the transaction, so the soft delete above rolls back.
    const inUse = await assignedContent(tx, id)
    if (inUse) {
      throw new ConflictError(
        'PROJECT_IN_USE',
        `This project still has ${inUse}. Move or delete them first.`
      )
    }
  })
}

/**
 * Check a project id handed in by a board, roadmap or collection form: it must
 * name a live project. Null and undefined (no project) pass.
 */
export async function assertProjectAssignable(projectId: ProjectId | null | undefined) {
  if (!projectId) return
  if (!(await getProjectById(projectId))) {
    throw new ValidationError('VALIDATION_ERROR', 'Unknown project')
  }
}
