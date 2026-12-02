// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
import { ProjectChooser, ProjectDenied, ProjectHero } from '../projects/project-views'

afterEach(cleanup)

const all = { boards: true, roadmap: true, helpCenter: true }
const TAJER = { slug: 'tajer-pro', name: 'تاجر برو', description: 'نوافذ المبيعات', sections: all }
const SNAPSHOT = {
  slug: 'snapshot',
  name: 'سناب شوت',
  description: null,
  sections: { boards: true, roadmap: false, helpCenter: false },
}

async function mount(ui: React.ReactNode, locale: 'en' | 'ar' = 'ar') {
  const rootRoute = createRootRouteWithContext<object>()({
    beforeLoad: () => ({
      session: null,
      settings: {
        featureFlags: { ...DEFAULT_FEATURE_FLAGS, helpCenter: true, feedback: true },
      },
    }),
    component: () => ui,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren(
      ['/', '/roadmap', '/hc'].map((path) => createRoute({ getParentRoute: () => rootRoute, path }))
    ),
    history: createMemoryHistory({ initialEntries: ['/'] }),
    context: {},
  })
  const messages = locale === 'ar' ? (ar as Record<string, string>) : {}
  return render(
    <div dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <QueryClientProvider client={new QueryClient()}>
        <IntlProvider locale={locale} messages={messages} onError={() => {}}>
          <RouterProvider router={router} />
        </IntlProvider>
      </QueryClientProvider>
    </div>
  )
}

const physicalSide =
  /(^|\s)(-?(left|right|ml|mr|pl|pr)-|text-(left|right)(\s|$)|border-[lr]-|rounded-[lr]{1,2}-)/

describe('ProjectChooser', () => {
  it('links each project by its own address, as a plain link', async () => {
    await mount(<ProjectChooser projects={[TAJER, SNAPSHOT]} />)
    const tajer = await screen.findByRole('link', { name: /تاجر برو/ })
    expect(tajer.getAttribute('href')).toBe('/tajer-pro')
    expect(screen.getByRole('link', { name: /سناب شوت/ }).getAttribute('href')).toBe('/snapshot')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('اختر مشروعًا')
  })

  it('uses no hard left or right classes (RTL-safe)', async () => {
    const { container } = await mount(<ProjectChooser projects={[TAJER, SNAPSHOT]} />)
    await screen.findByRole('heading', { level: 1 })
    const classes = Array.from(container.querySelectorAll('[class]')).map((n) => n.className)
    expect(classes.filter((c) => physicalSide.test(String(c)))).toEqual([])
  })
})

describe('ProjectHero', () => {
  it('names the project and links the sections it has', async () => {
    await mount(<ProjectHero project={TAJER} />)
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('تاجر برو')
    expect(screen.getByText('نوافذ المبيعات')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'خارطة الطريق' }).getAttribute('href')).toBe('/roadmap')
    expect(screen.getAllByRole('link').length).toBe(2)
  })

  it('leaves out the sections the project does not have', async () => {
    await mount(<ProjectHero project={SNAPSHOT} />)
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryAllByRole('link')).toEqual([])
  })

  it('uses no hard left or right classes (RTL-safe)', async () => {
    const { container } = await mount(<ProjectHero project={TAJER} />)
    await screen.findByRole('heading', { level: 1 })
    const classes = Array.from(container.querySelectorAll('[class]')).map((n) => n.className)
    expect(classes.filter((c) => physicalSide.test(String(c)))).toEqual([])
  })
})

describe('ProjectDenied', () => {
  it('says there is no access, in Arabic, and names nothing of the project', async () => {
    const { container } = await mount(<ProjectDenied />)
    expect(await screen.findByText('ليس لديك صلاحية الوصول إلى هذا المشروع')).toBeTruthy()
    expect(container.textContent).not.toContain('تاجر')
  })
})
