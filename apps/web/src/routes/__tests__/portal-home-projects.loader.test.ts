// @vitest-environment happy-dom
/**
 * What the portal root decides once projects are on (the multipleProjects
 * flag): one visible project is the root's destination, several get a chooser,
 * a project's own address gets its home (or, for a gated project the viewer is
 * outside of, the access message), and with the flag off nothing changes.
 */
import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_FEATURE_FLAGS } from '@/lib/shared/types/settings'

const state = vi.hoisted(() => ({
  response: { projects: [], current: null, denied: false } as {
    projects: unknown[]
    current: unknown
    denied: boolean
  },
  projectReads: 0,
  feedReads: 0,
}))

vi.mock('@/lib/server/functions/portal-projects', () => ({
  fetchPortalProjects: vi.fn(async () => {
    state.projectReads++
    return state.response
  }),
}))
vi.mock('@/lib/server/functions/powered-by', () => ({
  getShowPoweredByFn: vi.fn(async () => ({ showBadge: false, sourceUrl: null })),
}))
vi.mock('@/lib/server/functions/portal', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/functions/portal')>()),
  fetchPortalData: vi.fn(async () => {
    state.feedReads++
    return { boards: [], posts: { items: [], hasMore: false, total: 0 } }
  }),
}))

const { Route } = await import('../_portal/index')

type Loader = (ctx: {
  context: Record<string, unknown>
  location: { search: Record<string, unknown>; searchStr?: string; hash?: string }
}) => Promise<Record<string, unknown>>
const loader = (Route as unknown as { options: { loader: Loader } }).options.loader

const sections = { boards: true, roadmap: true, helpCenter: true }
const tajer = { id: 'project_1', slug: 'tajer-pro', name: 'Tajer Pro', description: 'x', sections }
const snapshot = {
  id: 'project_2',
  slug: 'snapshot',
  name: 'Snapshot',
  description: null,
  sections,
}

function run(flag: boolean, location: Partial<Parameters<Loader>[0]['location']> = {}) {
  return loader({
    context: {
      queryClient: new QueryClient(),
      session: null,
      settings: {
        name: 'Acme',
        slug: 'acme',
        featureFlags: { ...DEFAULT_FEATURE_FLAGS, multipleProjects: flag },
      },
    },
    location: { search: {}, searchStr: '', hash: '', ...location },
  })
}

beforeEach(() => {
  state.response = { projects: [], current: null, denied: false }
  state.projectReads = 0
  state.feedReads = 0
})

describe('portal root with projects', () => {
  it('changes nothing, and reads no projects, with the flag off', async () => {
    state.response = { projects: [tajer, snapshot], current: null, denied: false }
    const data = await run(false)
    expect(data.projectView).toEqual({ kind: 'none' })
    expect(state.projectReads).toBe(0)
    expect(state.feedReads).toBe(1)
  })

  it('sends the visitor to the only visible project', async () => {
    state.response = { projects: [tajer], current: null, denied: false }
    await expect(run(true)).rejects.toMatchObject({ options: { href: '/tajer-pro' } })
  })

  it('keeps the query and the fragment on the way there', async () => {
    state.response = { projects: [tajer], current: null, denied: false }
    await expect(run(true, { searchStr: '?sort=new', hash: 'composer' })).rejects.toMatchObject({
      options: { href: '/tajer-pro?sort=new#composer' },
    })
  })

  it('offers a chooser when several projects are visible, and loads no feed', async () => {
    state.response = { projects: [tajer, snapshot], current: null, denied: false }
    const data = await run(true)
    expect(data.projectView).toEqual({ kind: 'chooser', projects: [tajer, snapshot] })
    expect(state.feedReads).toBe(0)
  })

  it('leaves the page as it was when there is no project at all', async () => {
    const data = await run(true)
    expect(data.projectView).toEqual({ kind: 'none' })
    expect(state.feedReads).toBe(1)
  })

  it("shows a project's home, with the feed", async () => {
    state.response = {
      projects: [tajer, snapshot],
      current: { slug: 'tajer-pro', name: 'Tajer Pro', description: 'x' },
      denied: false,
    }
    const data = await run(true)
    expect(data.projectView).toEqual({
      kind: 'project',
      project: { slug: 'tajer-pro', name: 'Tajer Pro', description: 'x', sections },
    })
    expect(state.feedReads).toBe(1)
  })

  it('shows the access message, and loads no feed, for a gated project', async () => {
    state.response = { projects: [snapshot], current: null, denied: true }
    const data = await run(true)
    expect(data.projectView).toEqual({ kind: 'denied' })
    expect(state.feedReads).toBe(0)
  })
})
