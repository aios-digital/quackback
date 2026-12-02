// @vitest-environment happy-dom
/**
 * With «Powered by» hidden, the link to the running source is offered on every
 * portal page (AGPL section 13), so the portal layout carries it, not only the
 * feed's footer.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { IntlProvider } from 'react-intl'
import { afterEach, describe, expect, it } from 'vitest'
import { PortalSourceFooter } from '@/components/public/feedback/portal-powered-by'

afterEach(cleanup)

const show = (poweredBy: { showBadge: boolean; sourceUrl: string | null } | null) =>
  render(
    <IntlProvider locale="en">
      <PortalSourceFooter poweredBy={poweredBy} />
    </IntlProvider>
  )

describe("the portal layout's source link", () => {
  it('links the source when the badge is hidden', () => {
    show({ showBadge: false, sourceUrl: 'https://example.com/src' })
    expect(screen.getByRole('link', { name: 'Source code' }).getAttribute('href')).toBe(
      'https://example.com/src'
    )
  })

  it.each([
    [{ showBadge: true, sourceUrl: null }],
    [{ showBadge: false, sourceUrl: null }],
    [null],
  ])('adds nothing otherwise (%o)', (poweredBy) => {
    expect(show(poweredBy).container.innerHTML).toBe('')
  })

  it('is placed in the portal layout, for pages and the sign-in gate', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const layout = readFileSync(join(import.meta.dirname, '../_portal.tsx'), 'utf8')
    expect(layout.match(/<PortalSourceFooter /g)).toHaveLength(2)
  })
})
