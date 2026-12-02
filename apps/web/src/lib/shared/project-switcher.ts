/**
 * Where the project switcher sends a visitor: the same section (feedback,
 * roadmap, help center) of the chosen project when it has one, else that
 * project's home. The result is a full-page link: another project is another
 * document (the router only prefixes links of the current project).
 */
import { withProjectPrefix } from './project-rewrite'

export type ProjectSectionKey = 'feedback' | 'roadmap' | 'helpCenter'

/** What a project has assigned to it (see listVisibleProjects). */
export interface ProjectSectionsInfo {
  boards: boolean
  roadmap: boolean
  helpCenter: boolean
}

/** The section of the portal a path belongs to, or null (the changelog, settings, ...). */
export function sectionOfPath(
  pathname: string,
  currentSlug: string | null
): ProjectSectionKey | null {
  let path = pathname
  if (currentSlug && (path === `/${currentSlug}` || path.startsWith(`/${currentSlug}/`))) {
    path = path.slice(currentSlug.length + 1) || '/'
  }
  const root = path.split('/')[1] ?? ''
  if (root === '' || root === 'b') return 'feedback'
  if (root === 'roadmap') return 'roadmap'
  if (root === 'hc') return 'helpCenter'
  return null
}

const SECTION_PATH: Record<ProjectSectionKey, string> = {
  feedback: '/',
  roadmap: '/roadmap',
  helpCenter: '/hc',
}

function hasSection(section: ProjectSectionKey, sections: ProjectSectionsInfo): boolean {
  if (section === 'feedback') return sections.boards
  return section === 'roadmap' ? sections.roadmap : sections.helpCenter
}

/** The link that switches from the page at `pathname` (in `currentSlug`'s project, if any) to `target`. */
export function projectSwitchHref(
  pathname: string,
  currentSlug: string | null,
  target: { slug: string; sections: ProjectSectionsInfo }
): string {
  const section = sectionOfPath(pathname, currentSlug)
  const keep = section !== null && hasSection(section, target.sections)
  return withProjectPrefix(keep ? SECTION_PATH[section] : '/', target.slug)
}
