import { logger } from '@/lib/server/logger'
import type { CloudConfig } from './cloud.types'

const log = logger.child({ component: 'powered-by' })

export interface PoweredByOptions {
  /** `featureFlags.hidePoweredBy`: swap the badge for a link to the source. */
  hidePoweredBy?: boolean
  /** `SOURCE_CODE_URL`: the public source of the running fork. */
  sourceCodeUrl?: string | null
}

export interface PoweredByDisplay {
  /** Render the «Powered by Quackback» badge. */
  showBadge: boolean
  /** Render a link to the source here (an https URL), or nothing when null. */
  sourceUrl: string | null
}

/** The URL if it is a usable https URL, otherwise null. */
function httpsSourceUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed).protocol === 'https:' ? trimmed : null
  } catch {
    return null
  }
}

let warned = false

/** Test seam: the warning is once per process. */
export function resetPoweredByWarning(): void {
  warned = false
}

function warnSourceMissing(): void {
  if (warned) return
  warned = true
  log.warn(
    'hidePoweredBy is on but SOURCE_CODE_URL is unset or not an https URL; ' +
      'keeping the Powered by badge so the source is never left out'
  )
}

/**
 * What the portal, widget, and branded emails show in place of the badge.
 *
 * Self-hosted (cloud disabled) shows the badge unless the workspace turned
 * `hidePoweredBy` on; cloud hides it only with the hideBranding entitlement
 * (`isEntitled('hideBranding')` is the wrong check: it is true when cloud is
 * off, which would hide the badge on every OSS install).
 *
 * `hidePoweredBy` never drops attribution without offering the source: it
 * takes effect only with a usable https `sourceCodeUrl`, which is then shown
 * where the badge was. Without one the normal rule applies and a warning is
 * logged once.
 */
export function resolvePoweredBy(
  config: CloudConfig,
  options: PoweredByOptions = {}
): PoweredByDisplay {
  if (options.hidePoweredBy === true) {
    const sourceUrl = httpsSourceUrl(options.sourceCodeUrl)
    if (sourceUrl) return { showBadge: false, sourceUrl }
    warnSourceMissing()
  }
  const showBadge = !config.enabled || config.entitlements.hideBranding !== true
  return { showBadge, sourceUrl: null }
}

/** Whether the "Powered by Quackback" badge should render. */
export function shouldShowPoweredBy(config: CloudConfig, options: PoweredByOptions = {}): boolean {
  return resolvePoweredBy(config, options).showBadge
}
