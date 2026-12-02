// @vitest-environment node
/**
 * The project middleware: with the flag on, `/tajer-pro/...` is a request for
 * the project of that slug; every other request (a reserved route, an unknown
 * slug, the flag off) reaches the app untouched, exactly as before.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runWithLogContext } from '@/lib/server/log-context'
import { getRequestProject } from '@/lib/server/policy/project-scope'
import { PROJECT_SLUG_HEADER } from '@/lib/shared/project-rewrite'
import type { ProjectHostContext } from '../project-host-handler'

const state = vi.hoisted(() => ({
  flagOn: true,
  projects: new Map<string, { id: string; slug: string; segmentId: string | null }>(),
  lookups: [] as string[],
  accessLoads: 0,
}))

vi.mock('@/lib/server/domains/projects/project.access', () => ({
  loadProjectAccess: async () => {
    state.accessLoads++
  },
}))

vi.mock('@/lib/server/domains/settings/settings.service', () => ({
  getFeatureFlags: async () => ({ multipleProjects: state.flagOn }),
}))
vi.mock('@/lib/server/domains/projects/project.service', () => ({
  getProjectBySlug: async (slug: string) => {
    state.lookups.push(slug)
    return state.projects.get(slug) ?? null
  },
  getProjectById: async () => null,
}))

const { handleProjectHost } = await import('../project-host-handler')

interface Outcome {
  context: ProjectHostContext | undefined
  project: ReturnType<typeof getRequestProject>
}

async function run(path: string, headers: Record<string, string> = {}): Promise<Outcome> {
  const request = new Request(`https://portal.example.com${path}`, { headers })
  return runWithLogContext({ request_id: 'project-host-test' }, async () => {
    let context: ProjectHostContext | undefined
    await handleProjectHost({
      request,
      next: async (opts) => {
        context = opts?.context
        return {}
      },
    })
    return { context, project: getRequestProject() }
  })
}

describe('handleProjectHost', () => {
  beforeEach(() => {
    state.flagOn = true
    state.lookups = []
    state.projects = new Map([
      ['tajer-pro', { id: 'project_1', slug: 'tajer-pro', segmentId: 'segment_paid' }],
      ['snapshot', { id: 'project_2', slug: 'snapshot', segmentId: null }],
    ])
  })

  it.each([
    '/tajer-pro/b/ideas/posts/post_1',
    '/tajer-pro/roadmap',
    '/tajer-pro/hc/articles/setup',
    '/tajer-pro',
    '/tajer-pro/',
  ])('names the project for %s and records it on the request', async (path) => {
    const outcome = await run(path)
    expect(outcome.context).toEqual({ projectSlug: 'tajer-pro' })
    expect(outcome.project).toEqual({
      id: 'project_1',
      slug: 'tajer-pro',
      segmentId: 'segment_paid',
    })
  })

  it.each(['/b/ideas', '/roadmap', '/hc/articles/x', '/admin/settings', '/api/v1/posts', '/'])(
    'leaves the reserved route %s untouched, without a lookup',
    async (path) => {
      const outcome = await run(path)
      expect(outcome.context).toBeUndefined()
      expect(outcome.project).toBeNull()
      expect(state.lookups).toEqual([])
    }
  )

  it('lets an unknown slug fall through as before', async () => {
    const outcome = await run('/nobody/b/ideas')
    expect(outcome.context).toBeUndefined()
    expect(outcome.project).toBeNull()
  })

  it('does nothing while the flag is off, so project URLs are plain unknown paths', async () => {
    state.flagOn = false
    const outcome = await run('/tajer-pro/b/ideas')
    expect(outcome.context).toBeUndefined()
    expect(outcome.project).toBeNull()
    expect(state.lookups).toEqual([])
  })

  it('reads the project from the header on a server function call, which has no page path', async () => {
    const outcome = await run('/_serverFn/abc123', { [PROJECT_SLUG_HEADER]: 'snapshot' })
    expect(outcome.project?.slug).toBe('snapshot')
    expect(outcome.context).toEqual({ projectSlug: 'snapshot' })
  })

  it('reads the header on the widget API too, but ignores it on a page', async () => {
    const widget = await run('/api/widget/search', { [PROJECT_SLUG_HEADER]: 'snapshot' })
    expect(widget.project?.slug).toBe('snapshot')
    const page = await run('/b/ideas', { [PROJECT_SLUG_HEADER]: 'snapshot' })
    expect(page.project).toBeNull()
  })

  it('ignores a malformed or reserved header value', async () => {
    for (const value of ['', 'Bad Slug', '../admin', 'admin', 'x']) {
      const outcome = await run('/_serverFn/abc', { [PROJECT_SLUG_HEADER]: value })
      expect(outcome.project).toBeNull()
    }
  })

  it('does not take a project from the path of an API or asset request', async () => {
    expect((await run('/api/tajer-pro/x')).project).toBeNull()
    expect((await run('/assets/tajer-pro.js')).project).toBeNull()
  })
})

describe('the project gate of a request', () => {
  it.each(['/', '/b/ideas', '/_serverFn/x', '/api/widget/search', '/api/mcp', '/hc/sitemap.xml'])(
    'is resolved for %s, which names no project',
    async (path) => {
      state.accessLoads = 0
      await run(path)
      expect(state.accessLoads).toBe(1)
    }
  )

  it.each(['/api/health', '/assets/app.js'])('is not resolved for %s', async (path) => {
    state.accessLoads = 0
    await run(path)
    expect(state.accessLoads).toBe(0)
  })
})
