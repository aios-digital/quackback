// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { IntlProvider } from 'react-intl'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { DEFAULT_FEATURE_FLAGS } from '@/lib/shared/types/settings'
import ar from '@/locales/ar.json'

const state = vi.hoisted(() => ({
  response: { projects: [], current: null, denied: false } as {
    projects: unknown[]
    current: unknown
    denied: boolean
  },
}))

vi.mock('@/lib/server/functions/portal-projects', () => ({
  fetchPortalProjects: vi.fn(async () => state.response),
}))
vi.mock('@/lib/server/functions/portal', () => ({
  fetchPublicBoards: vi.fn(),
  fetchPublicPosts: vi.fn(),
  fetchPublicStatuses: vi.fn(),
  fetchPublicTags: vi.fn(),
  fetchAvatars: vi.fn(),
  fetchPublicRoadmaps: vi.fn(),
  fetchPublicRoadmapPosts: vi.fn(),
  fetchPortalData: vi.fn(),
}))

const { ProjectSwitcher } = await import('../project-switcher')

afterEach(cleanup)

const all = { boards: true, roadmap: true, helpCenter: true }
const project = (slug: string, name: string, sections = all) => ({
  id: `project_${slug}`,
  slug,
  name,
  description: null,
  sections,
})
const TAJER = project('tajer-pro', 'تاجر برو')
const SNAPSHOT = project('snapshot', 'سناب شوت', { boards: true, roadmap: false, helpCenter: true })

beforeEach(() => {
  state.response = { projects: [TAJER, SNAPSHOT], current: TAJER, denied: false }
})

async function mount({
  flag = true,
  path = '/',
  projectSlug = 'tajer-pro' as string | null,
  dir = 'ltr',
  locale = 'en',
}: {
  flag?: boolean
  path?: string
  projectSlug?: string | null
  dir?: 'ltr' | 'rtl'
  locale?: string
} = {}) {
  const rootRoute = createRootRouteWithContext<object>()({
    beforeLoad: () => ({
      session: null,
      projectSlug,
      settings: { featureFlags: { ...DEFAULT_FEATURE_FLAGS, multipleProjects: flag } },
    }),
    component: () => <ProjectSwitcher />,
  })
  const routes = ['/', '/roadmap', '/hc'].map((p) =>
    createRoute({ getParentRoute: () => rootRoute, path: p })
  )
  const router = createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [path] }),
    context: {},
  })
  const messages = locale === 'ar' ? (ar as Record<string, string>) : {}
  return render(
    <div dir={dir}>
      <QueryClientProvider client={new QueryClient()}>
        <IntlProvider locale={locale} messages={messages} onError={() => {}}>
          <RouterProvider router={router} />
        </IntlProvider>
      </QueryClientProvider>
    </div>
  )
}

async function open(options?: Parameters<typeof mount>[0]) {
  await mount(options)
  const trigger = await screen.findByRole('button', { name: /project/i })
  await userEvent.click(trigger)
  return screen.findAllByRole('menuitem')
}

describe('ProjectSwitcher', () => {
  it('renders nothing while the multipleProjects flag is off', async () => {
    const { container } = await mount({ flag: false })
    await new Promise((r) => setTimeout(r, 50))
    expect(container.querySelector('button')).toBeNull()
  })

  it('renders nothing when the viewer can see only one project', async () => {
    state.response = { projects: [TAJER], current: TAJER, denied: false }
    const { container } = await mount()
    await new Promise((r) => setTimeout(r, 50))
    expect(container.querySelector('button')).toBeNull()
  })

  it('lists only the projects the viewer may see, and marks the current one', async () => {
    const items = await open()
    expect(items.map((i) => i.textContent)).toEqual(['تاجر برو', 'سناب شوت'])
    expect(items[0]!.getAttribute('aria-current')).toBe('true')
    expect(items[1]!.getAttribute('aria-current')).toBeNull()
  })

  it('does not list a project the server left out (a gated one, for an outsider)', async () => {
    state.response = {
      projects: [SNAPSHOT, project('other', 'Other')],
      current: null,
      denied: true,
    }
    const items = await open()
    expect(items.map((i) => i.textContent)).toEqual(['سناب شوت', 'Other'])
  })

  it('goes to the other project as a plain link, keeping the home section', async () => {
    const items = await open()
    expect(items[1]!.tagName).toBe('A')
    expect(items[1]!.getAttribute('href')).toBe('/snapshot')
  })

  it('keeps the help center section when the other project has one', async () => {
    const items = await open({ path: '/hc' })
    expect(items[1]!.getAttribute('href')).toBe('/snapshot/hc')
  })

  it('falls back to the home when the other project has no roadmap', async () => {
    const items = await open({ path: '/roadmap' })
    expect(items[1]!.getAttribute('href')).toBe('/snapshot')
  })

  it('reads the section from a prefixed path too', async () => {
    // The test router has no such route; the switcher still reads the location.
    const items = await open({ path: '/tajer-pro/hc/articles/x' })
    expect(items[1]!.getAttribute('href')).toBe('/snapshot/hc')
  })

  it('is keyboard operable and labelled', async () => {
    await mount()
    const trigger = await screen.findByRole('button', { name: /project/i })
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'))
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getAllByRole('menuitem').length).toBe(2)
  })

  it('lays out with logical properties under dir=rtl, in Arabic', async () => {
    const { container } = await mount({ dir: 'rtl', locale: 'ar' })
    const trigger = await screen.findByRole('button', { name: /المشروع/ })
    await userEvent.click(trigger)
    await screen.findAllByRole('menuitem')
    expect(container.querySelector('[dir]')?.getAttribute('dir')).toBe('rtl')
    const nodes = [trigger, ...Array.from(document.body.querySelectorAll('[role="menu"] *'))]
    const tokens = nodes
      .flatMap((n) => Array.from(n.classList))
      .filter((t) => !t.startsWith('data-'))
    const physical = tokens.filter((t) =>
      /^(-?(left|right|ml|mr|pl|pr)(-|$)|text-(left|right)$|border-[lr](-|$)|rounded-[lr]{1,2}(-|$)|float-)/.test(
        t
      )
    )
    expect(physical).toEqual([])
  })
})
