/**
 * The router's URL rewrite: the two portal rewrites in one. A project prefix
 * (project-rewrite.ts) is stripped first and written last, so a section's home
 * (section-home-rewrite.ts) is matched on the path inside the project.
 */
import { createIsomorphicFn, getGlobalStartContext } from '@tanstack/react-start'
import { projectSlugFromDocument, rewriteFromProject, rewriteToProject } from './project-rewrite'
import {
  currentSectionHome,
  rewriteFromSectionHome,
  rewriteToSectionHome,
} from './section-home-rewrite'

/** The project of the request being rendered (server) or of the page (browser). */
export const currentProjectSlug = createIsomorphicFn()
  .server((): string | null => {
    try {
      const context = getGlobalStartContext() as { projectSlug?: string } | undefined
      return context?.projectSlug ?? null
    } catch {
      // Outside a request (or before the request middleware ran).
      return null
    }
  })
  .client((): string | null => projectSlugFromDocument(document))

export function rewriteInput(url: URL, slug: string | null, home: string | null): URL | undefined {
  const withoutProject = rewriteToProject(url, slug)
  return rewriteToSectionHome(withoutProject ?? url, home) ?? withoutProject
}

export function rewriteOutput(url: URL, slug: string | null, home: string | null): URL | undefined {
  const withoutHome = rewriteFromSectionHome(url, home)
  return rewriteFromProject(withoutHome ?? url, slug) ?? withoutHome
}

export const portalRewrite = {
  input: ({ url }: { url: URL }) => rewriteInput(url, currentProjectSlug(), currentSectionHome()),
  output: ({ url }: { url: URL }) => rewriteOutput(url, currentProjectSlug(), currentSectionHome()),
}
