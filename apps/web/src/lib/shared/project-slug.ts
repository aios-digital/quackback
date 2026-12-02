/**
 * Project slugs: the rules a slug must meet and the URL segments it may not
 * take. A project lives at `/<slug>/...`, so a slug equal to a root route of
 * the app (`/admin`, `/b`, `/hc`, ...) would shadow that route. This module has
 * no database dependency, so the admin form can use it too.
 *
 * The reserved list is kept here and nowhere else. project-slug.test.ts walks
 * the route files and fails when a new root route appears that is not in it.
 */

/** The first URL segment of every route the app serves, plus static files. */
export const RESERVED_PROJECT_SLUGS: ReadonlySet<string> = new Set([
  // Portal
  'b',
  'hc',
  'help',
  'roadmap',
  'changelog',
  'status',
  'support',
  'settings',
  'notifications',
  'u',
  // Platform
  'admin',
  'api',
  'apps',
  'auth',
  'widget',
  'oauth',
  'onboarding',
  'device',
  'csat',
  'unsubscribe',
  'complete-signup',
  'portal-invite',
  'verify-magic-link',
  'e2e',
  // Files and well-known paths
  'sitemap.xml',
  'robots.txt',
  'favicon.ico',
  '.well-known',
  'assets',
])

export const PROJECT_SLUG_MAX_LENGTH = 48

/** Lowercase letters, digits and single inner hyphens; 2 to 48 characters. */
const PROJECT_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isReservedProjectSlug(slug: string): boolean {
  return RESERVED_PROJECT_SLUGS.has(slug.trim().toLowerCase())
}

export function isValidProjectSlug(slug: string): boolean {
  return (
    slug.length >= 2 && slug.length <= PROJECT_SLUG_MAX_LENGTH && PROJECT_SLUG_PATTERN.test(slug)
  )
}

/**
 * The first URL segment a route file serves, or null for a file that adds no
 * root segment (a layout, the home page, a test). Follows TanStack Router's
 * file naming: dots nest, `[.]` is a literal dot, a leading underscore is a
 * pathless layout and a trailing one escapes the parent's layout. Used by the
 * drift test only.
 */
export function rootSegmentOfRouteFile(file: string): string | null {
  const path = file.replaceAll('\\', '/')
  if (path.split('/').includes('__tests__')) return null
  const dotted = path
    .replace(/\.(tsx|ts)$/, '')
    .replace(/\[\.\]/g, '\u0000')
    .replace(/\//g, '.')
  const segments = dotted.split('.').filter((part) => part !== '' && !part.startsWith('_'))
  const first = segments[0]
  if (first === undefined || first === 'index' || first.startsWith('$')) return null
  return first.replace(/_$/, '').replace(/\u0000/g, '.')
}
