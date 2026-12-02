import { resolvePoweredBy, type PoweredByDisplay } from './powered-by'

/**
 * The live display decision for this workspace: cloud entitlements, the
 * `hidePoweredBy` option and the process's `SOURCE_CODE_URL`. Used by the
 * portal and widget loaders and the email footer, so the three agree.
 */
export async function getPoweredByDisplay(): Promise<PoweredByDisplay> {
  const [{ getCloudConfig }, { isFeatureEnabled }, { config }] = await Promise.all([
    import('./cloud.service'),
    import('../settings.service'),
    import('@/lib/server/config'),
  ])
  const [cloud, hidePoweredBy] = await Promise.all([
    getCloudConfig(),
    isFeatureEnabled('hidePoweredBy'),
  ])
  return resolvePoweredBy(cloud, { hidePoweredBy, sourceCodeUrl: config.sourceCodeUrl })
}
