import { describe, expect, it } from 'vitest'
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import {
  RESERVED_PROJECT_SLUGS,
  isReservedProjectSlug,
  isValidProjectSlug,
  rootSegmentOfRouteFile,
} from '../project.slug'

const ROUTES_DIR = join(__dirname, '../../../../../routes')

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? routeFiles(join(dir, entry.name)) : [join(dir, entry.name)]
  )
}

describe('project slugs', () => {
  it('reserves the portal and platform routes', () => {
    for (const slug of [
      'admin',
      'api',
      'auth',
      'b',
      'hc',
      'roadmap',
      'changelog',
      'status',
      'support',
      'settings',
      'widget',
      'notifications',
      'u',
      'sitemap.xml',
      'robots.txt',
    ]) {
      expect(isReservedProjectSlug(slug), slug).toBe(true)
    }
    expect(isReservedProjectSlug('ADMIN')).toBe(true)
    expect(isReservedProjectSlug(' Admin ')).toBe(true)
    expect(isReservedProjectSlug('tajer-pro')).toBe(false)
  })

  it('accepts lowercase letters, digits and inner hyphens only', () => {
    for (const ok of ['tajer-pro', 'a1', 'snapshot', 'app-2-b']) {
      expect(isValidProjectSlug(ok), ok).toBe(true)
    }
    for (const bad of [
      '',
      'a',
      'Tajer',
      'tajer pro',
      'tajer_pro',
      '-tajer',
      'tajer-',
      'tajer--pro',
      'تاجر',
      'a.b',
      'x'.repeat(49),
    ]) {
      expect(isValidProjectSlug(bad), bad).toBe(false)
    }
  })

  it('reserves every root-level route of the app (fails when a new one appears)', () => {
    const roots = new Set<string>()
    for (const file of routeFiles(ROUTES_DIR)) {
      const root = rootSegmentOfRouteFile(relative(ROUTES_DIR, file))
      if (root) roots.add(root)
    }
    expect(roots.size).toBeGreaterThan(15)
    const unreserved = [...roots].filter((root) => !RESERVED_PROJECT_SLUGS.has(root))
    expect(
      unreserved,
      'Add each new root route to RESERVED_PROJECT_SLUGS in project.slug.ts'
    ).toEqual([])
  })

  it('reads the first URL segment of a route file', () => {
    expect(rootSegmentOfRouteFile('_portal.b.$slug.posts.$postId.tsx')).toBe('b')
    expect(rootSegmentOfRouteFile('_portal/roadmap.index.tsx')).toBe('roadmap')
    expect(rootSegmentOfRouteFile('_portal/index.tsx')).toBeNull()
    expect(rootSegmentOfRouteFile('__root.tsx')).toBeNull()
    expect(rootSegmentOfRouteFile('_portal.tsx')).toBeNull()
    expect(rootSegmentOfRouteFile('admin/settings.general.tsx')).toBe('admin')
    expect(rootSegmentOfRouteFile('admin.login.tsx')).toBe('admin')
    expect(rootSegmentOfRouteFile('robots[.]txt.ts')).toBe('robots.txt')
    expect(rootSegmentOfRouteFile('sitemap[.]xml.ts')).toBe('sitemap.xml')
    expect(rootSegmentOfRouteFile('[.]well-known.openid-configuration.ts')).toBe('.well-known')
    expect(rootSegmentOfRouteFile('help.$.tsx')).toBe('help')
    expect(rootSegmentOfRouteFile('settings.billing_.checkout.tsx')).toBe('settings')
    expect(rootSegmentOfRouteFile('__tests__/x.test.ts')).toBeNull()
    expect(rootSegmentOfRouteFile('_portal/__tests__/x.test.tsx')).toBeNull()
  })
})
