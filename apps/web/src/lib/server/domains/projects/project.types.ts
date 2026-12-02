import type { projects } from '@/lib/server/db'
import type { SegmentId } from '@quackback/ids'

export type Project = typeof projects.$inferSelect

export interface CreateProjectInput {
  slug: string
  name: string
  description?: string | null
  /** Optional gate: only members of this segment see the project. */
  segmentId?: SegmentId | null
  /** Defaults to after the last project. */
  position?: number
}

export interface UpdateProjectInput {
  slug?: string
  name?: string
  description?: string | null
  segmentId?: SegmentId | null
  position?: number
}
