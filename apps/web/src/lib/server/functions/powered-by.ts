import { createServerFn } from '@tanstack/react-start'

/**
 * Public: whether the Powered-by badge should render, and the source link that
 * takes its place when the workspace hides it. Self-hosted shows the badge
 * unless the hide option is on with a valid SOURCE_CODE_URL.
 */
export const getShowPoweredByFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getPoweredByDisplay } =
    await import('@/lib/server/domains/settings/cloud/powered-by.service')
  return getPoweredByDisplay()
})
