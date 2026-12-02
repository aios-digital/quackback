import { pgTable, text, timestamp, integer, boolean, index, uniqueIndex } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { typeIdWithDefault, typeIdColumnNullable } from '@quackback/ids/drizzle'
import { segments } from './segments'

/**
 * A project groups the boards, roadmaps and help center collections of one
 * app inside a single portal. Off unless the `multipleProjects` flag is on;
 * a board, roadmap or collection without a project belongs to the default one.
 */
export const projects = pgTable(
  'projects',
  {
    id: typeIdWithDefault('project')('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    // Optional gate: only members of this segment see the project.
    segmentId: typeIdColumnNullable('segment')('segment_id').references(() => segments.id, {
      onDelete: 'set null',
    }),
    position: integer('position').notNull().default(0),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    // Unique among live projects only: a deleted project frees its slug.
    uniqueIndex('projects_slug_unique')
      .on(table.slug)
      .where(sql`deleted_at IS NULL`),
    index('projects_position_idx').on(table.position),
    index('projects_deleted_at_idx').on(table.deletedAt),
  ]
)
