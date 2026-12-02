/**
 * The project a portal request is for.
 *
 * A multi-project portal serves `/<project-slug>/...`. The request middleware
 * (middleware/project-host-handler.ts) resolves the project once and records
 * it on the request's log context; the central view filters (boardViewFilter,
 * postViewFilter, helpCenterVisibilityConditions, the roadmap readers) read it
 * from here. Scoping the filters rather than each caller means a reader that
 * already honours the viewer's access honours the project as well, and a
 * forgotten caller cannot leak another app's content.
 *
 * Naming no project is not a way around the gates. The request's project comes
 * from the URL or a header the client chooses, so while `multipleProjects` is
 * on, a request (or job) without one limits everyone but the team to content
 * with no project, or of a project whose gate they pass. What that takes is
 * loaded once per request or job (domains/projects/project.access.ts); where
 * nothing was loaded, only content with no project passes. With the flag off
 * nothing is added, so behaviour is exactly as before.
 *
 * A project may carry a segment gate. A viewer outside that segment sees none
 * of the project's content: the filters collapse to false. Teammates bypass
 * the gate, as in policy/segment-gate.ts.
 */
import { sql, type SQL } from 'drizzle-orm'
import { toUuid } from '@quackback/ids'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { getLogContext } from '@/lib/server/log-context'
import { segmentGateAllows } from './segment-gate'
import { ANONYMOUS_ACTOR, isTeamActor, type Actor } from './types'

const PROJECT_KEY = Symbol.for('quackback.requestProject')
const ACCESS_KEY = Symbol.for('quackback.projectAccess')

/** What the filters need to know about the request's project. */
export interface RequestProject {
  id: string
  slug: string
  /** The project's access gate: only members of this segment may see it. */
  segmentId: string | null
}

/** The request's project, or null when the request is not scoped to one. */
export function getRequestProject(): RequestProject | null {
  const store = getLogContext() as Record<PropertyKey, unknown> | undefined
  return (store?.[PROJECT_KEY] as RequestProject | undefined) ?? null
}

/** Record the request's project. A no-op outside a request scope. */
export function setRequestProject(project: RequestProject | null): void {
  const store = getLogContext() as Record<PropertyKey, unknown> | undefined
  if (store) store[PROJECT_KEY] = project
}

/** What the gate needs when a request names no project. */
export interface ProjectAccess {
  /** The `multipleProjects` flag. */
  enabled: boolean
  /** Every live project and its gate. */
  projects: ReadonlyArray<{ id: string; segmentId: string | null }>
}

/** Record the unit of work's project access. A no-op outside a request scope. */
export function setProjectAccess(access: ProjectAccess): void {
  const store = getLogContext() as Record<PropertyKey, unknown> | undefined
  if (store) store[ACCESS_KEY] = access
}

function getProjectAccess(): ProjectAccess | undefined {
  const store = getLogContext() as Record<PropertyKey, unknown> | undefined
  return store?.[ACCESS_KEY] as ProjectAccess | undefined
}

/**
 * The projects whose content `actor` may see, or null for no limit (the team,
 * or the flag off). Nothing loaded answers none.
 */
function allowedProjectIds(actor: Actor): string[] | null {
  // A teammate's test customer reads every board, but only its own ideas.
  if (isTeamActor(actor) || actor.testFeedback?.canView) return null
  const access = getProjectAccess()
  if (!access) return []
  if (!access.enabled) return null
  return access.projects
    .filter((p) => !p.segmentId || segmentGateAllows(actor, [p.segmentId]))
    .map((p) => p.id)
}

/**
 * SQL predicate keeping rows of no project, or of a project `actor` may see,
 * whichever project the request names. For content shared by every project
 * that points at a project's (a changelog entry's linked posts). Undefined when
 * there is nothing to limit.
 */
export function projectAudienceFilter(actor: Actor, column: AnyPgColumn | SQL): SQL | undefined {
  const allowed = allowedProjectIds(actor)
  if (!allowed) return undefined
  if (allowed.length === 0) return sql`${column} IS NULL`
  const ids = sql.join(
    allowed.map((id) => sql`${toUuid(id as never)}::uuid`),
    sql`, `
  )
  return sql`(${column} IS NULL OR ${column} IN (${ids}))`
}

/** Whether `actor` may see the request's project at all (always true with no project). */
export function projectGateAllows(actor: Actor): boolean {
  const project = getRequestProject()
  if (!project?.segmentId) return true
  return segmentGateAllows(actor, [project.segmentId])
}

/**
 * SQL predicate keeping rows of the request's project: `column` is the row's
 * (or its board's / category's) `project_id`. A viewer the project's gate
 * refuses gets a constant false. With no project on the request it is
 * {@link projectAudienceFilter}; undefined means callers add nothing.
 */
export function projectScopeFilter(actor: Actor, column: AnyPgColumn | SQL): SQL | undefined {
  const project = getRequestProject()
  if (!project) return projectAudienceFilter(actor, column)
  if (!projectGateAllows(actor)) return sql`false`
  return sql`${column} = ${toUuid(project.id)}::uuid`
}

/**
 * Single-row twin of {@link projectScopeFilter}. A row of another project, or
 * one with no project while the request has one, is not part of this portal.
 * Callers pass the row's `projectId`; a row that does not say is refused
 * wherever the access was loaded with the flag on.
 */
export function projectAllowsRow(actor: Actor, rowProjectId: string | null | undefined): boolean {
  const project = getRequestProject()
  if (!project) {
    const allowed = allowedProjectIds(actor)
    if (!allowed || rowProjectId === null) return true
    // `undefined` is a shape the types forbid; with nothing loaded it can only
    // come from a hand-built row, since every database row carries the column.
    if (rowProjectId === undefined) return !getProjectAccess()
    return allowed.includes(rowProjectId)
  }
  if (!projectGateAllows(actor)) return false
  return rowProjectId === project.id
}

/**
 * {@link projectScopeFilter} for a reader that has no viewer to test the gate
 * with (the assistant's content retrieval is asked by ceiling, not by actor).
 * A gated project is closed to such a reader, as an unresolved viewer never
 * passes a segment gate (policy/segment-gate.ts). `forTeam` is the team's own
 * retrieval, which a request naming no project does not limit.
 */
export function projectScopeFilterForUnresolvedViewer(
  column: AnyPgColumn | SQL,
  { forTeam = false }: { forTeam?: boolean } = {}
): SQL | undefined {
  const project = getRequestProject()
  if (!project) return forTeam ? undefined : projectAudienceFilter(ANONYMOUS_ACTOR, column)
  if (project.segmentId) return sql`false`
  return sql`${column} = ${toUuid(project.id)}::uuid`
}
