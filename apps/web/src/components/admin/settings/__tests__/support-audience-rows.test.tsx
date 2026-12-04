// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/lib/client/hooks/use-segments-queries', () => ({
  useAdminSegments: () => ({ data: [] }),
}))

import { SupportAudienceRow } from '../support-audience-rows'

afterEach(cleanup)

describe('SupportAudienceRow', () => {
  it('is hidden when there is nothing to choose or undo', () => {
    const { container } = render(
      <SupportAudienceRow selected={[]} onChange={vi.fn()} disabled={false} />
    )
    expect(container.textContent).toBe('')
  })

  it('still lists a deleted segment that limits support, so it can be unticked', async () => {
    const onChange = vi.fn()
    render(<SupportAudienceRow selected={['segment_gone']} onChange={onChange} disabled={false} />)
    expect(screen.getByText('Deleted segment')).toBeTruthy()
    await userEvent.click(screen.getByRole('checkbox'))
    expect(onChange).toHaveBeenCalledWith([])
  })
})
