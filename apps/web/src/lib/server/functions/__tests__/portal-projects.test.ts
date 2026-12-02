import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  granted: true,
  visible: [] as Array<Record<string, unknown>>,
  current: null as null | { slug: string; name: string; description: string | null },
  gateAllows: true,
}))

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => ({ handler: (fn: () => unknown) => fn }),
}))
vi.mock('../portal-access', () => ({
  resolvePortalAccessForRequest: async () =>
    state.granted
      ? { granted: true, reason: 'public' }
      : { granted: false, reason: 'unauthorized' },
}))
vi.mock('../auth-helpers', () => ({
  getOptionalAuth: async () => null,
  policyActorFromAuth: async () => ({ principalType: 'anonymous', segmentIds: new Set() }),
}))
vi.mock('@/lib/server/domains/projects/project.visible', () => ({
  listVisibleProjects: async () => state.visible,
}))
vi.mock('@/lib/server/domains/projects/current-project', () => ({
  getCurrentProject: async () => state.current,
}))
vi.mock('@/lib/server/policy/project-scope', () => ({
  projectGateAllows: () => state.gateAllows,
}))

const { fetchPortalProjects } = (await import('../portal-projects')) as unknown as {
  fetchPortalProjects: () => Promise<{
    projects: unknown[]
    current: unknown
    denied: boolean
  }>
}

const sections = { boards: true, roadmap: true, helpCenter: true }
const tajer = { id: 'project_1', slug: 'tajer-pro', name: 'Tajer Pro', description: null, sections }
const snapshot = { id: 'project_2', slug: 'snapshot', name: 'Snapshot', description: 'x', sections }

describe('fetchPortalProjects', () => {
  beforeEach(() => {
    state.granted = true
    state.visible = [tajer, snapshot]
    state.current = null
    state.gateAllows = true
  })

  it('lists the visible projects on the root, with no current one', async () => {
    expect(await fetchPortalProjects()).toEqual({
      projects: [tajer, snapshot],
      current: null,
      denied: false,
    })
  })

  it('names the current project when the viewer may see it', async () => {
    state.current = { slug: 'tajer-pro', name: 'Tajer Pro', description: 'About' }
    const result = await fetchPortalProjects()
    expect(result.current).toEqual({ slug: 'tajer-pro', name: 'Tajer Pro', description: 'About' })
    expect(result.denied).toBe(false)
  })

  it("denies a gated project's page to an outsider, without its name", async () => {
    state.visible = [snapshot]
    state.current = { slug: 'tajer-pro', name: 'Tajer Pro', description: 'Secret' }
    state.gateAllows = false
    const result = await fetchPortalProjects()
    expect(result).toEqual({ projects: [snapshot], current: null, denied: true })
    expect(JSON.stringify(result)).not.toContain('Secret')
  })

  it('answers nothing when the portal gate refuses the viewer', async () => {
    state.granted = false
    expect(await fetchPortalProjects()).toEqual({ projects: [], current: null, denied: false })
  })
})
