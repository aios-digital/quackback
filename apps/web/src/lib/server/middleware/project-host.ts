/**
 * Projects at `/<slug>/...`: the framework binding. The routing itself is
 * project-host-handler.ts, behind a dynamic import because `start.ts` is a
 * client entry as well as a server one, and the handler reaches the database.
 */
import { createMiddleware } from '@tanstack/react-start'

export const projectHostMiddleware = createMiddleware().server(async ({ next, request }) => {
  const { handleProjectHost } = await import('./project-host-handler')
  return handleProjectHost({
    request,
    next: (opts) => Promise.resolve(opts ? next(opts) : next()),
  })
})
