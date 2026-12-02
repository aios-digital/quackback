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
 * With no project on the request (the flag is off, the URL has no project
 * prefix, a background job, the admin panel) every function here answers "no
 * restriction", so behaviour is exactly as before.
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
import type { Actor } from './types'

const PROJECT_KEY = Symbol.for('quackback.requestProject')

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

/** Whether `actor` may see the request's project at all (always true with no project). */
export function projectGateAllows(actor: Actor): boolean {
  const project = getRequestProject()
  if (!project?.segmentId) return true
  return segmentGateAllows(actor, [project.segmentId])
}

/**
 * SQL predicate keeping rows of the request's project: `column` is the row's
 * (or its board's / category's) `project_id`. Undefined when the request has
 * no project, so callers add nothing. A viewer the project's gate refuses
 * gets a constant false.
 */
export function projectScopeFilter(actor: Actor, column: AnyPgColumn | SQL): SQL | undefined {
  const project = getRequestProject()
  if (!project) return undefined
  if (!projectGateAllows(actor)) return sql`false`
  return sql`${column} = ${toUuid(project.id)}::uuid`
}

/**
 * Single-row twin of {@link projectScopeFilter}. A row of another project, or
 * one with no project while the request has one, is not part of this portal.
 */
export function projectAllowsRow(actor: Actor, rowProjectId: string | null | undefined): boolean {
  const project = getRequestProject()
  if (!project) return true
  if (!projectGateAllows(actor)) return false
  return rowProjectId === project.id
}

/**
 * {@link projectScopeFilter} for a reader that has no viewer to test the gate
 * with (the assistant's content retrieval is asked by ceiling, not by actor).
 * A gated project is closed to such a reader, as an unresolved viewer never
 * passes a segment gate (policy/segment-gate.ts).
 */
export function projectScopeFilterForUnresolvedViewer(column: AnyPgColumn | SQL): SQL | undefined {
  const project = getRequestProject()
  if (!project) return undefined
  if (project.segmentId) return sql`false`
  return sql`${column} = ${toUuid(project.id)}::uuid`
}
