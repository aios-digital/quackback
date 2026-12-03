import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { useIntl } from 'react-intl'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5
const STEP = 1.25

/** The zoom after one wheel step: up (negative delta) enlarges, down shrinks. */
export function nextZoom(zoom: number, deltaY: number): number {
  const next = deltaY < 0 ? zoom * STEP : zoom / STEP
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next))
}

type Shown = { src: string; alt: string }
type View = { zoom: number; x: number; y: number }
const FITTED: View = { zoom: MIN_ZOOM, x: 0, y: 0 }

/** The image a click or key press landed on, unless it already is a link. */
function zoomableImage(target: EventTarget): HTMLImageElement | null {
  if (!(target instanceof HTMLImageElement) || target.closest('a')) return null
  return target
}

/** Makes each zoomable image focusable and shows it can be clicked. */
function markImages(root: HTMLElement) {
  for (const image of root.querySelectorAll('img')) {
    if (image.closest('a')) continue
    image.tabIndex = 0
    image.setAttribute('role', 'button')
    image.style.cursor = 'zoom-in'
  }
}

/** Opens any image inside `children` in a dialog that zooms and pans. */
export function ArticleImageZoom({ children }: { children: ReactNode }) {
  const intl = useIntl()
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [shown, setShown] = useState<Shown | null>(null)
  const [view, setView] = useState<View>(FITTED)

  const title = intl.formatMessage({ id: 'portal.imageZoom.title', defaultMessage: 'Image' })

  // The article HTML arrives as is, and React may write it again at any time,
  // so images are marked whenever they appear.
  useEffect(() => {
    const element = root.current
    if (!element) return
    markImages(element)
    const observer = new MutationObserver(() => markImages(element))
    observer.observe(element, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  function open(target: EventTarget) {
    const image = zoomableImage(target)
    if (!image) return false
    setView(FITTED)
    setShown({ src: image.currentSrc || image.src, alt: image.alt })
    return true
  }

  function zoomBy(deltaY: number) {
    if (deltaY === 0) return
    setView((v) => {
      const zoom = nextZoom(v.zoom, deltaY)
      return zoom === MIN_ZOOM ? FITTED : { ...v, zoom }
    })
  }

  function onPointerMove(event: PointerEvent) {
    if (event.buttons === 0) drag.current = null
    const from = drag.current
    if (!from || view.zoom === MIN_ZOOM) return
    drag.current = { x: event.clientX, y: event.clientY }
    setView((v) => ({ ...v, x: v.x + event.clientX - from.x, y: v.y + event.clientY - from.y }))
  }

  return (
    <>
      <div
        ref={root}
        onClick={(event) => open(event.target)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          if (open(event.target)) event.preventDefault()
        }}
      >
        {children}
      </div>
      <Dialog open={shown !== null} onOpenChange={(next) => !next && setShown(null)}>
        <DialogContent className="flex h-[90vh] w-[95vw] max-w-[95vw] flex-col gap-2 p-3 sm:max-w-[95vw]">
          <DialogTitle className="sr-only">{shown?.alt || title}</DialogTitle>
          <div
            className="flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden"
            style={{ cursor: view.zoom > MIN_ZOOM ? 'grab' : 'default' }}
            onWheel={(event) => zoomBy(event.deltaY)}
            onDoubleClick={() => setView(FITTED)}
            onPointerDown={(event) => {
              if (event.button === 0) drag.current = { x: event.clientX, y: event.clientY }
            }}
            onPointerMove={onPointerMove}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onPointerLeave={() => (drag.current = null)}
          >
            {shown && (
              <img
                data-testid="zoomed-image"
                src={shown.src}
                alt={shown.alt}
                draggable={false}
                className="max-h-full max-w-full object-contain"
                style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
              />
            )}
          </div>
          <div className="flex justify-center gap-2" dir="ltr">
            <Button
              variant="outline"
              size="sm"
              onClick={() => zoomBy(1)}
              aria-label={intl.formatMessage({
                id: 'portal.imageZoom.zoomOut',
                defaultMessage: 'Zoom out',
              })}
            >
              −
            </Button>
            <Button variant="outline" size="sm" onClick={() => setView(FITTED)}>
              {Math.round(view.zoom * 100)}%
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => zoomBy(-1)}
              aria-label={intl.formatMessage({
                id: 'portal.imageZoom.zoomIn',
                defaultMessage: 'Zoom in',
              })}
            >
              +
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
