/**
 * The URL side of projects. A project lives at `/<project-slug>/...`: its
 * boards at `/<slug>/b/<board>`, its roadmap at `/<slug>/roadmap`, its help
 * center at `/<slug>/hc/...`, and `/<slug>` is its home. The routes themselves
 * stay where they are; the router's URL rewrite strips the prefix before
 * matching and writes it back into every link the router generates.
 *
 * Only a request the server recognised as a project's (the middleware in
 * server/middleware/project-host-handler.ts: the flag is on and the slug is a
 * project) carries a slug here, so with the flag off, or for any other first
 * segment, every function answers undefined and the URL is left alone.
 *
 * Links built outside the router (emails, notifications, the sitemap) use
 * {@link withProjectPrefix}.
 */
/** The mark the server puts on the document, read by the browser's router. */
export const PROJECT_SLUG_ATTRIBUTE = 'data-project-slug'

/** Sent by the browser on server function calls, which do not carry the page's path. */
export const PROJECT_SLUG_HEADER = 'x-project-slug'

/**
 * The first segment of the portal pages that belong to a project: the boards,
 * the roadmap and the help center (and the project's home, the root). Everything
 * else (the changelog, status and support pages, the account pages under
 * /settings and /notifications, /u, /admin, the API) is shared by every project
 * and is never prefixed.
 */
const PROJECT_SECTION_ROOTS: ReadonlySet<string> = new Set(['b', 'roadmap', 'hc'])

/** The URL to match in place of `url` (the prefix removed), or undefined to leave it be. */
export function rewriteToProject(url: URL, slug: string | null): URL | undefined {
  if (!slug) return undefined
  const prefix = `/${slug}`
  if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return undefined
  // Only the sections the output prefixes; `/<slug>/admin` is not a page.
  const pathname = url.pathname.slice(prefix.length) || '/'
  if (!belongsToProject(pathname)) return undefined
  const rewritten = new URL(url)
  rewritten.pathname = pathname
  return rewritten
}

function belongsToProject(pathname: string): boolean {
  if (pathname === '/') return true
  const root = pathname.split('/')[1] ?? ''
  return PROJECT_SECTION_ROOTS.has(root)
}

/** The URL to show for `url` (the prefix written), or undefined to leave it be. */
export function rewriteFromProject(url: URL, slug: string | null): URL | undefined {
  if (!slug || !belongsToProject(url.pathname)) return undefined
  const rewritten = new URL(url)
  rewritten.pathname = url.pathname === '/' ? `/${slug}` : `/${slug}${url.pathname}`
  return rewritten
}

/**
 * The path of a project page as a link outside the router writes it:
 * `/b/x` of project `tajer-pro` is `/tajer-pro/b/x`. A path that is not a
 * project page (or no project) is returned as given.
 */
export function withProjectPrefix(path: string, slug: string | null | undefined): string {
  if (!slug) return path
  const queryStart = path.search(/[?#]/)
  const pathname = queryStart === -1 ? path : path.slice(0, queryStart)
  const rest = queryStart === -1 ? '' : path.slice(queryStart)
  if (!belongsToProject(pathname)) return path
  return `${pathname === '/' ? `/${slug}` : `/${slug}${pathname}`}${rest}`
}

/** The slug the server marked the document with, or null. */
export function projectSlugFromDocument(doc: Document): string | null {
  const slug = doc.documentElement.getAttribute(PROJECT_SLUG_ATTRIBUTE)
  return slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null
}
