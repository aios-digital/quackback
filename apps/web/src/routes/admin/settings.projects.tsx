import { createFileRoute, redirect } from '@tanstack/react-router'
import { useSuspenseQuery } from '@tanstack/react-query'
import { adminQueries } from '@/lib/client/queries/admin'
import { ProjectsSettingsPage } from '@/components/admin/settings/projects/projects-settings'
import { PERMISSIONS } from '@/lib/shared/permissions'
import { assertSettingsPageAccess } from '@/lib/shared/settings-page-access'
import { readBatch } from '@/lib/client/queries/read-batch'
import { adminPageHead } from '@/lib/client/admin-head'
import { useAdminSegments } from '@/lib/client/hooks/use-segments-queries'

export const Route = createFileRoute('/admin/settings/projects')({
  head: adminPageHead('Projects settings'),
  beforeLoad: ({ context }) => {
    if (!context.settings?.featureFlags?.multipleProjects) {
      throw redirect({ to: '/admin/settings/general' })
    }
  },
  loader: async ({ context }) => {
    assertSettingsPageAccess(context.permissions, '/admin/settings/projects')
    const ensure = readBatch(context.queryClient)
    // The optional segment gate needs segment.view, which settings.manage does not imply.
    await Promise.all([
      ensure(adminQueries.projects()),
      context.permissions?.includes(PERMISSIONS.SEGMENT_VIEW)
        ? ensure(adminQueries.segments())
        : undefined,
    ])
    return {}
  },
  component: ProjectsPage,
})

function ProjectsPage() {
  const projects = useSuspenseQuery(adminQueries.projects())
  const { data: segments = [] } = useAdminSegments()
  return (
    <ProjectsSettingsPage
      projects={projects.data}
      segments={segments.map((segment) => ({ id: segment.id, name: segment.name }))}
    />
  )
}
