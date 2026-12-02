// @vitest-environment happy-dom
/**
 * The footer under the portal's filter panel: the «Powered by» badge, or, when
 * the workspace hides it, a link to the running fork's source in its place.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { IntlProvider } from 'react-intl'
import type { ReactNode } from 'react'
import { PortalPoweredBy } from '../portal-powered-by'

const SOURCE = 'https://github.com/acme/portal-fork'

function wrap(ui: ReactNode, locale = 'en', messages: Record<string, string> = {}) {
  return render(
    <IntlProvider locale={locale} messages={messages}>
      {ui}
    </IntlProvider>
  )
}

afterEach(cleanup)

describe('PortalPoweredBy', () => {
  it('renders the badge by default', () => {
    wrap(<PortalPoweredBy workspaceSlug="acme" />)
    expect(screen.getByText('Quackback')).toBeInTheDocument()
    expect(screen.queryByText('Source code')).toBeNull()
  })

  it('keeps the badge when it is not hidden, even if a source URL is passed', () => {
    wrap(<PortalPoweredBy workspaceSlug="acme" sourceCodeUrl={SOURCE} />)
    expect(screen.getByText('Quackback')).toBeInTheDocument()
    expect(screen.queryByText('Source code')).toBeNull()
  })

  it('renders the source link, not the badge, when the badge is hidden', () => {
    wrap(<PortalPoweredBy workspaceSlug="acme" showBadge={false} sourceCodeUrl={SOURCE} />)
    const link = screen.getByRole('link', { name: 'Source code' })
    expect(link).toHaveAttribute('href', SOURCE)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.queryByText('Quackback')).toBeNull()
  })

  it('uses the translated message for the link text', () => {
    wrap(<PortalPoweredBy showBadge={false} sourceCodeUrl={SOURCE} />, 'ar', {
      'portal.sourceCode.link': 'الشيفرة المصدرية',
    })
    expect(screen.getByRole('link', { name: 'الشيفرة المصدرية' })).toHaveAttribute('href', SOURCE)
  })

  it('renders nothing when the badge is hidden and there is no source URL', () => {
    const { container } = wrap(<PortalPoweredBy showBadge={false} />)
    expect(container).toBeEmptyDOMElement()
  })
})
