import { useQuery } from '@tanstack/react-query'
import { useRouterState, useRouteContext } from '@tanstack/react-router'
import { useIntl, FormattedMessage } from 'react-intl'
import { CheckIcon, ChevronUpDownIcon } from '@heroicons/react/24/solid'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useFeatureFlag } from '@/lib/client/hooks/use-root-context'
import { portalQueries } from '@/lib/client/queries/portal'
import { projectSwitchHref } from '@/lib/shared/project-switcher'

/**
 * The header's project switcher (multipleProjects). It lists only the projects
 * this viewer may see and is left out when there is nothing to switch between.
 * Another project is another page load: its links are plain anchors, which the
 * router would not prefix for it.
 */
export function ProjectSwitcher() {
  // A separate component, so a portal with projects off reads nothing at all.
  return useFeatureFlag('multipleProjects') ? <ProjectSwitcherMenu /> : null
}

function ProjectSwitcherMenu() {
  const intl = useIntl()
  const { data } = useQuery(portalQueries.projects())
  const currentSlug = useRouteContext({
    from: '__root__',
    select: (context) => context.projectSlug ?? null,
  })
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  const projects = data?.projects ?? []
  if (projects.length < 2) return null

  const current = projects.find((project) => project.slug === currentSlug)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          data-project-switcher=""
          aria-label={
            current
              ? intl.formatMessage(
                  {
                    id: 'portal.projects.switcher.ariaCurrent',
                    defaultMessage: 'Switch project. Current project: {name}',
                  },
                  { name: current.name }
                )
              : intl.formatMessage({
                  id: 'portal.projects.switcher.aria',
                  defaultMessage: 'Switch project',
                })
          }
          className="max-w-[9rem] min-w-0 shrink gap-1 px-2 font-medium sm:max-w-[12rem]"
        >
          <span className="truncate">
            {current?.name ?? (
              <FormattedMessage id="portal.projects.switcher.label" defaultMessage="Project" />
            )}
          </span>
          <ChevronUpDownIcon className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[12rem]">
        <DropdownMenuLabel>
          <FormattedMessage id="portal.projects.switcher.label" defaultMessage="Project" />
        </DropdownMenuLabel>
        {projects.map((project) => {
          const isCurrent = project.slug === currentSlug
          return (
            <DropdownMenuItem key={project.id} asChild>
              <a
                href={projectSwitchHref(pathname, currentSlug, project)}
                aria-current={isCurrent ? 'true' : undefined}
              >
                <span className="min-w-0 flex-1 truncate">{project.name}</span>
                {isCurrent && <CheckIcon className="ms-auto h-4 w-4" aria-hidden="true" />}
              </a>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
