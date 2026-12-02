/**
 * A job has no request, so the runner resolves the project gate for it: a job
 * that asks who may see a post (a subscriber email) answers as a request would,
 * instead of treating every project as closed.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanupQueues, closeHarness, ensureJobQueueSchema, testDb, uniqueQueue } from './harness'

vi.mock('@/lib/server/db', () => ({
  db: new Proxy(
    {},
    {
      get(_t, prop) {
        const handle = testDb()
        const value = Reflect.get(handle as object, prop, handle)
        return typeof value === 'function' ? value.bind(handle) : value
      },
    }
  ),
}))
vi.mock('@/lib/server/workspaces/workspace-context', async (original) => ({
  ...(await original<typeof import('@/lib/server/workspaces/workspace-context')>()),
  getCurrentWorkspace: () => null,
}))
vi.mock('@/lib/server/domains/settings/settings.service', () => ({
  getFeatureFlags: async () => ({ multipleProjects: true }),
}))
vi.mock('@/lib/server/domains/projects/project.service', () => ({
  listProjects: async () => [
    { id: 'project_open', segmentId: null },
    { id: 'project_paid', segmentId: 'segment_paid' },
  ],
}))

import { runWithLogContext } from '@/lib/server/log-context'
import { canViewBoard } from '@/lib/server/policy/boards'
import { ANONYMOUS_ACTOR } from '@/lib/server/policy/types'
import { __setJobDefinitionsForTests } from '../definitions'
import { claimJobs, enqueueJob } from '../job-queue'
import { resetJobHandlers, runJob } from '../runner'

const created: string[] = []

beforeAll(async () => {
  await ensureJobQueueSchema()
})

afterEach(() => {
  __setJobDefinitionsForTests(null)
  resetJobHandlers()
})

afterAll(async () => {
  await cleanupQueues(created)
  await closeHarness()
})

describe('the project gate in a job', () => {
  it('is resolved before the handler runs', async () => {
    const seen: boolean[] = []
    const queue = uniqueQueue('project-access')
    created.push(queue)
    const access = {
      view: 'anonymous',
      vote: 'anonymous',
      comment: 'anonymous',
      submit: 'anonymous',
      segments: { view: [], vote: [], comment: [], submit: [] },
      moderation: { anonPosts: 'inherit', signedPosts: 'inherit', comments: 'inherit' },
    } as never
    __setJobDefinitionsForTests([
      {
        name: queue,
        maxAttempts: 1,
        leaseMs: 30_000,
        handler: async () => async () => {
          for (const projectId of ['project_open', 'project_paid']) {
            seen.push(canViewBoard(ANONYMOUS_ACTOR, { access, projectId }).allowed)
          }
        },
      },
    ])
    await enqueueJob({ queue, maxAttempts: 1 })
    const [job] = await claimJobs({ specs: [{ queue, limit: 1, leaseMs: 30_000 }] })
    expect(await runWithLogContext({ request_id: 'job' }, () => runJob(job!))).toBe('succeeded')
    expect(seen).toEqual([true, false])
  })
})
