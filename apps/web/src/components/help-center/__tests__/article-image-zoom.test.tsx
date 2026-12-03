// @vitest-environment happy-dom
/** Article images open in a dialog and zoom with the mouse wheel. */
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { IntlProvider } from 'react-intl'
import { ArticleImageZoom, nextZoom, MIN_ZOOM, MAX_ZOOM } from '../article-image-zoom'

afterEach(cleanup)

const show = () =>
  render(
    <IntlProvider locale="en">
      <ArticleImageZoom>
        <p>text</p>
        <img src="/a.jpg" alt="Settings" />
        <a href="/x">
          <img src="/b.jpg" alt="Linked" />
        </a>
      </ArticleImageZoom>
    </IntlProvider>
  )

const zoomed = () => screen.getByTestId('zoomed-image')

describe('nextZoom', () => {
  it('grows on wheel up, shrinks on wheel down, and stays in range', () => {
    expect(nextZoom(1, -100)).toBeGreaterThan(1)
    expect(nextZoom(2, 100)).toBeLessThan(2)
    expect(nextZoom(MIN_ZOOM, 100)).toBe(MIN_ZOOM)
    expect(nextZoom(MAX_ZOOM, -100)).toBe(MAX_ZOOM)
  })
})

describe('ArticleImageZoom', () => {
  it('opens the clicked image in a dialog', () => {
    show()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByAltText('Settings'))
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(zoomed().getAttribute('src')).toContain('/a.jpg')
  })

  it('leaves a linked image to its link, and ignores text', () => {
    show()
    fireEvent.click(screen.getByAltText('Linked'))
    fireEvent.click(screen.getByText('text'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens from the keyboard', () => {
    show()
    const image = screen.getByAltText('Settings')
    expect(image.getAttribute('tabindex')).toBe('0')
    fireEvent.keyDown(image, { key: 'Enter' })
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('marks an image that arrives after the first render', async () => {
    show()
    const late = document.createElement('img')
    late.alt = 'Late'
    screen.getByText('text').append(late)
    await waitFor(() => expect(late.getAttribute('role')).toBe('button'))
    expect(late.tabIndex).toBe(0)
  })

  const openZoomedIn = () => {
    show()
    fireEvent.click(screen.getByAltText('Settings'))
    fireEvent.wheel(zoomed().parentElement!, { deltaY: -100 })
  }

  it('keeps the zoom when the enlarged image is clicked', () => {
    openZoomedIn()
    fireEvent.click(zoomed())
    expect(zoomed().style.transform).toContain('scale(1.25)')
  })

  it('pans by dragging with a finger or the mouse', () => {
    openZoomedIn()
    const stage = zoomed().parentElement!
    fireEvent.pointerDown(stage, { button: 0, buttons: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(stage, { buttons: 1, clientX: 40, clientY: 30 })
    expect(zoomed().style.transform).toContain('translate(30px, 20px)')
  })

  it('ignores a sideways scroll', () => {
    openZoomedIn()
    fireEvent.wheel(zoomed().parentElement!, { deltaX: 100, deltaY: 0 })
    expect(zoomed().style.transform).toContain('scale(1.25)')
  })

  it('zooms with the wheel and resets on double click', () => {
    show()
    fireEvent.click(screen.getByAltText('Settings'))
    fireEvent.wheel(zoomed().parentElement!, { deltaY: -100 })
    expect(zoomed().style.transform).toContain('scale(1.25)')
    fireEvent.doubleClick(zoomed().parentElement!)
    expect(zoomed().style.transform).toContain('scale(1)')
  })
})
