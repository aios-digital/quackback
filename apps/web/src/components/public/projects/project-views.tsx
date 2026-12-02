import { Link } from '@tanstack/react-router'
import { FormattedMessage, useIntl } from 'react-intl'
import { LockClosedIcon } from '@heroicons/react/24/outline'
import { EmptyState } from '@/components/shared/empty-state'
import { usePortalNavItems } from '@/components/public/use-portal-nav-items'
import { withProjectPrefix } from '@/lib/shared/project-rewrite'
import type { ProjectSectionsInfo } from '@/lib/shared/project-switcher'

/** A project as the portal's pages show it (see fetchPortalProjects). */
export interface ProjectCardData {
  slug: string
  name: string
  description: string | null
  sections: ProjectSectionsInfo
}

const ENTRY_CLASS =
  'inline-flex items-center rounded-lg border border-border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent'

/**
 * The top of a project's home, in place of the workspace welcome card: its
 * name and description, and entries to the sections it has. The feedback
 * boards are the feed that follows; the roadmap and help center are links
 * here, written under the project by the router.
 */
export function ProjectHero({ project }: { project: ProjectCardData }) {
  const intl = useIntl()
  const navTypes = new Set(usePortalNavItems().map((item) => item.id))
  const showRoadmap = project.sections.roadmap && navTypes.has('roadmap')
  const showHelp = project.sections.helpCenter && navTypes.has('help')

  return (
    <section
      data-project-home=""
      className="portal-card portal-welcome [--portal-card-edge:60%] [--portal-card-fill:60%] [--portal-card-rest-shadow:none] mb-6 rounded-xl border p-5 sm:p-6"
    >
      <h1 className="font-heading text-2xl font-semibold">{project.name}</h1>
      {project.description && (
        <p className="mt-2 max-w-prose text-muted-foreground">{project.description}</p>
      )}
      {(showRoadmap || showHelp) && (
        <nav
          aria-label={intl.formatMessage({
            id: 'portal.projects.switcher.label',
            defaultMessage: 'Project',
          })}
          className="mt-4 flex flex-wrap gap-2"
        >
          {showRoadmap && (
            <Link to="/roadmap" className={ENTRY_CLASS}>
              <FormattedMessage id="portal.header.nav.roadmap" defaultMessage="Roadmap" />
            </Link>
          )}
          {showHelp && (
            <Link to="/hc" className={ENTRY_CLASS}>
              <FormattedMessage id="portal.header.nav.help" defaultMessage="Help Center" />
            </Link>
          )}
        </nav>
      )}
    </section>
  )
}

/**
 * The portal root when several projects are visible: a card for each. Another
 * project is another page load, so the cards are plain links.
 */
export function ProjectChooser({ projects }: { projects: ProjectCardData[] }) {
  return (
    <section data-project-chooser="" className="py-8">
      <h1 className="font-heading text-2xl font-semibold">
        <FormattedMessage id="portal.projects.chooser.title" defaultMessage="Choose a project" />
      </h1>
      <p className="mt-2 text-muted-foreground">
        <FormattedMessage
          id="portal.projects.chooser.description"
          defaultMessage="Pick the app whose feedback, roadmap and help center you want to see."
        />
      </p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {projects.map((project) => (
          <li key={project.slug}>
            <a
              href={withProjectPrefix('/', project.slug)}
              className="portal-card block h-full rounded-xl border p-5 transition-colors hover:bg-accent/50"
            >
              <span className="block font-heading text-lg font-semibold">{project.name}</span>
              {project.description && (
                <span className="mt-1 block text-sm text-muted-foreground">
                  {project.description}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * A gated project, opened by someone outside its segment. The page shows
 * nothing of the project (not even its name), only how to get in.
 */
export function ProjectDenied() {
  const intl = useIntl()
  return (
    <EmptyState
      icon={LockClosedIcon}
      title={intl.formatMessage({
        id: 'portal.projects.denied.title',
        defaultMessage: 'You do not have access to this project',
      })}
      description={intl.formatMessage({
        id: 'portal.projects.denied.description',
        defaultMessage:
          'Sign in with the account that has access to see its feedback, roadmap and help center.',
      })}
      className="py-24"
    />
  )
}
