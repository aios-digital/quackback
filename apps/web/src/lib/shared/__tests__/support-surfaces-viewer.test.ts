import { describe, it, expect } from 'vitest'
import {
  isPortalChatStartEnabled,
  isPortalSupportSurfaceEnabled,
  withSupportViewer,
} from '../support-surfaces'

const flags = { supportInbox: true, supportTickets: true }

describe('support surface for an excluded viewer', () => {
  it('is hidden, tickets included', () => {
    const portal = { support: { enabled: true, viewerExcluded: true } }
    expect(isPortalChatStartEnabled(flags, portal)).toBe(false)
    expect(isPortalSupportSurfaceEnabled(flags, portal)).toBe(false)
  })

  it('stays on for everyone else', () => {
    expect(isPortalSupportSurfaceEnabled(flags, { support: { enabled: true } })).toBe(true)
  })
})

describe('marking the viewer', () => {
  const settings = {
    name: 'w',
    portalConfig: { support: { enabled: true, allowedSegmentIds: ['segment_paid'] } },
  }

  it('hides support from an excluded viewer and drops the segment ids', () => {
    expect(withSupportViewer(settings, false).portalConfig.support).toEqual({
      enabled: true,
      viewerExcluded: true,
    })
  })

  it('drops the segment ids for an included viewer too, without touching the input', () => {
    expect(withSupportViewer(settings, true).portalConfig.support).toEqual({ enabled: true })
    expect(settings.portalConfig.support.allowedSegmentIds).toEqual(['segment_paid'])
  })
})
