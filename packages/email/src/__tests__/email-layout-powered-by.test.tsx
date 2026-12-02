import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { render } from '@react-email/components'
import { EmailLayout } from '../templates/email-layout'
import { EmailPoweredByProvider } from '../powered-by'

const SOURCE = 'https://github.com/acme/portal-fork'

async function html(
  provider: { value: boolean; sourceUrl?: string | null } | null,
  props: { showPoweredBy?: boolean } = {}
) {
  const layout = createElement(EmailLayout, { preview: 'p', ...props }, 'body text')
  return render(
    provider ? createElement(EmailPoweredByProvider, { ...provider, children: layout }) : layout
  )
}

describe('EmailLayout footer branding', () => {
  it('shows the Powered by link by default', async () => {
    const out = await html(null)
    expect(out).toContain('Powered by Quackback')
    expect(out).not.toContain('Source code')
  })

  it('swaps it for the source link when the badge is hidden and a source is offered', async () => {
    const out = await html({ value: false, sourceUrl: SOURCE })
    expect(out).not.toContain('Powered by Quackback')
    expect(out).toContain('Source code')
    expect(out).toContain(SOURCE)
  })

  it('shows neither when the badge is hidden and no source is offered', async () => {
    const out = await html({ value: false, sourceUrl: null })
    expect(out).not.toContain('Powered by Quackback')
    expect(out).not.toContain('Source code')
  })

  it('adds no anchor to a capability-free template that opts out of the footer', async () => {
    const out = await html({ value: false, sourceUrl: SOURCE }, { showPoweredBy: false })
    expect(out).not.toContain('Source code')
    expect(out).not.toContain(SOURCE)
  })
})
