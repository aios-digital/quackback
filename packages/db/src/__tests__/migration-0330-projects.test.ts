import { describe, it, expect, afterAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { createDb, type Database } from '../client'

/**
 * 0330 adds the projects table and a nullable project_id on boards,
 * roadmaps and kb_categories. The file runs twice over scratch tables: the
 * first run must create everything, the second must change nothing and keep
 * the rows, and a deleted project must null the pointers of its boards.
 */
// A CRLF checkout (Windows) reads the same file.
const MIGRATION = readFileSync(join(__dirname, '../../drizzle/0330_projects.sql'), 'utf8').replace(
  /\r\n/g,
  '\n'
)

const DB_URL = process.env.DATABASE_URL
let db: Database | null = null
const dbAvailable = !!DB_URL
if (DB_URL) db = createDb(DB_URL, { max: 1 })

afterAll(async () => {
  // @ts-expect-error optional teardown
  await db?.$client?.end?.()
})

const ROLLBACK = new Error('rollback')

/** Run `fn` in a transaction that is always rolled back. */
async function scratch(fn: (tx: Database) => Promise<void>) {
  await db!
    .transaction(async (tx) => {
      await fn(tx as unknown as Database)
      throw ROLLBACK
    })
    .catch((err) => {
      if (err !== ROLLBACK) throw err
    })
}

async function columnExists(tx: Database, table: string, column: string): Promise<boolean> {
  const rows = (await tx.execute(
    sql`SELECT 1 FROM information_schema.columns WHERE table_name = ${table} AND column_name = ${column}`
  )) as unknown as unknown[]
  return rows.length === 1
}

describe.skipIf(!dbAvailable)('migration 0330 projects', () => {
  it('is additive and replay-safe', () => {
    expect(MIGRATION.split('\n')[0]).toBe('-- @contract: additive')
    expect(MIGRATION).not.toMatch(/\bUPDATE\b|\bDROP\b|SET NOT NULL/)
  })

  it('creates the table and the three columns, and a replay changes nothing', async () => {
    await scratch(async (tx) => {
      // The migrations already ran: undo 0330 so the file runs for real.
      await tx.execute(sql`ALTER TABLE boards DROP COLUMN IF EXISTS project_id`)
      await tx.execute(sql`ALTER TABLE roadmaps DROP COLUMN IF EXISTS project_id`)
      await tx.execute(sql`ALTER TABLE kb_categories DROP COLUMN IF EXISTS project_id`)
      await tx.execute(sql`DROP TABLE IF EXISTS projects`)

      await tx.execute(sql.raw(MIGRATION))
      for (const t of ['boards', 'roadmaps', 'kb_categories']) {
        expect(await columnExists(tx, t, 'project_id')).toBe(true)
      }
      await tx.execute(
        sql`INSERT INTO projects (id, slug, name) VALUES (gen_random_uuid(), 'tajer-pro', 'Tajer Pro')`
      )
      await tx.execute(sql.raw(MIGRATION))
      const rows = (await tx.execute(
        sql`SELECT slug, position, is_default FROM projects`
      )) as unknown as { slug: string; position: number; is_default: boolean }[]
      expect(rows).toEqual([{ slug: 'tajer-pro', position: 0, is_default: false }])
    })
  })

  it('keeps slugs unique among live projects only and nulls pointers on hard delete', async () => {
    await scratch(async (tx) => {
      await tx.execute(
        sql`INSERT INTO projects (id, slug, name, deleted_at) VALUES (gen_random_uuid(), 'a', 'A', now())`
      )
      await tx.execute(
        sql`INSERT INTO projects (id, slug, name) VALUES (gen_random_uuid(), 'a', 'A2')`
      )
      await expect(
        tx.transaction((inner) =>
          inner.execute(
            sql`INSERT INTO projects (id, slug, name) VALUES (gen_random_uuid(), 'a', 'A3')`
          )
        )
      ).rejects.toThrow()
      await tx.execute(sql`
        INSERT INTO boards (id, slug, name, project_id)
        SELECT gen_random_uuid(), 'b1', 'B1', id FROM projects WHERE deleted_at IS NULL AND slug = 'a'
      `)
      await tx.execute(sql`DELETE FROM projects WHERE deleted_at IS NULL AND slug = 'a'`)
      const rows = (await tx.execute(
        sql`SELECT project_id FROM boards WHERE slug = 'b1'`
      )) as unknown as { project_id: string | null }[]
      expect(rows[0].project_id).toBeNull()
    })
  })
})
