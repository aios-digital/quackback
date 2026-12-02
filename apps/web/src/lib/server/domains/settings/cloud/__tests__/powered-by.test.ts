import { describe, expect, it, vi } from 'vitest'
import { DISABLED_CLOUD_CONFIG, type CloudConfig } from '../cloud.types'
import { isEntitled } from '../entitlements'
import { resetPoweredByWarning, resolvePoweredBy, shouldShowPoweredBy } from '../powered-by'

const warn = vi.hoisted(() => vi.fn())
vi.mock('@/lib/server/logger', () => ({
  logger: { child: () => ({ warn, info: vi.fn(), error: vi.fn(), debug: vi.fn() }) },
}))

function cloudOn(overrides: Partial<CloudConfig> = {}): CloudConfig {
  return {
    ...DISABLED_CLOUD_CONFIG,
    enabled: true,
    plan: 'pro',
    ...overrides,
  }
}

describe('shouldShowPoweredBy', () => {
  it('always shows on a self-hosted install, even though isEntitled(hideBranding) is true', () => {
    expect(isEntitled(DISABLED_CLOUD_CONFIG, 'hideBranding')).toBe(true)
    expect(shouldShowPoweredBy(DISABLED_CLOUD_CONFIG)).toBe(true)
  })

  it('is the same rule for portal, widget, and branded emails', () => {
    expect(shouldShowPoweredBy(DISABLED_CLOUD_CONFIG)).toBe(true)
    expect(shouldShowPoweredBy(cloudOn({ entitlements: { hideBranding: true } }))).toBe(false)
  })

  it('shows on cloud until the add-on is purchased', () => {
    expect(shouldShowPoweredBy(cloudOn({ entitlements: {} }))).toBe(true)
    expect(shouldShowPoweredBy(cloudOn({ entitlements: { hideBranding: false } }))).toBe(true)
  })

  it('hides on cloud only when the overlay is purchased', () => {
    expect(shouldShowPoweredBy(cloudOn({ entitlements: { hideBranding: true } }))).toBe(false)
  })
})

describe('resolvePoweredBy: the hide option offers the source instead', () => {
  const SOURCE = 'https://github.com/acme/portal-fork'

  it('is unchanged when the option is off, whatever the source URL', () => {
    expect(resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: false })).toEqual({
      showBadge: true,
      sourceUrl: null,
    })
    expect(
      resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: false, sourceCodeUrl: SOURCE })
    ).toEqual({ showBadge: true, sourceUrl: null })
    expect(resolvePoweredBy(DISABLED_CLOUD_CONFIG)).toEqual({ showBadge: true, sourceUrl: null })
  })

  it('hides the badge and offers the source when the option is on with an https URL', () => {
    expect(
      resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: true, sourceCodeUrl: SOURCE })
    ).toEqual({ showBadge: false, sourceUrl: SOURCE })
    expect(
      shouldShowPoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: true, sourceCodeUrl: SOURCE })
    ).toBe(false)
  })

  it('keeps the badge when the option is on and the URL is missing, blank, http or malformed', () => {
    for (const sourceCodeUrl of [undefined, null, '', '   ', 'http://x.example/src', 'nope']) {
      expect(
        resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: true, sourceCodeUrl })
      ).toEqual({ showBadge: true, sourceUrl: null })
    }
  })

  it('rejects a javascript: or data: URL', () => {
    for (const sourceCodeUrl of ['javascript:alert(1)', 'data:text/html,hi']) {
      expect(
        resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: true, sourceCodeUrl }).sourceUrl
      ).toBeNull()
    }
  })

  it('leaves the cloud entitlement rule as it was when the option is off', () => {
    expect(resolvePoweredBy(cloudOn({ entitlements: {} }), {}).showBadge).toBe(true)
    expect(resolvePoweredBy(cloudOn({ entitlements: { hideBranding: true } }), {}).showBadge).toBe(
      false
    )
  })

  it('on cloud the option hides the badge too, and the source is still offered', () => {
    expect(
      resolvePoweredBy(cloudOn({ entitlements: {} }), {
        hidePoweredBy: true,
        sourceCodeUrl: SOURCE,
      })
    ).toEqual({ showBadge: false, sourceUrl: SOURCE })
    expect(
      resolvePoweredBy(cloudOn({ entitlements: { hideBranding: true } }), {
        hidePoweredBy: true,
        sourceCodeUrl: SOURCE,
      })
    ).toEqual({ showBadge: false, sourceUrl: SOURCE })
  })

  it('warns once when the option is on without a usable URL, never when it is off or fine', () => {
    resetPoweredByWarning()
    warn.mockClear()
    resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: false })
    resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: true, sourceCodeUrl: SOURCE })
    expect(warn).not.toHaveBeenCalled()
    resolvePoweredBy(DISABLED_CLOUD_CONFIG, { hidePoweredBy: true })
    resolvePoweredBy(DISABLED_CLOUD_CONFIG, {
      hidePoweredBy: true,
      sourceCodeUrl: 'http://x.example',
    })
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
