import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../icons'
import type { MockContent } from '../../looks/BlogMock'
import { BlogBrowser } from '../../looks/Stage'
import { lockScroll, restoreFocus } from '../../shell/scrollLock'
import { useFocusTrap } from '../../shell/useFocusTrap'
import { useV2 } from '../../shell/V2Context'

const GROW_MS = 460
const SHRINK_MS = 340
const EASE = 'cubic-bezier(.2, .8, .2, 1)'
const MAX_WIDTH = 1120

interface Box {
  left: number
  top: number
  width: number
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const frameOf = ({ left, top, width }: Box) => ({ left: `${left}px`, top: `${top}px`, width: `${width}px` })

/** The browser bar and borders: everything in the window that isn't the 16:10 page. */
const chromeOf = (r: DOMRect) => Math.max(0, r.height - ((r.width - 2) * 10) / 16)

/** The enlarged window: as wide as fits the screen, centered. */
function bigBox(chrome: number): Box {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const margin = vw < 600 ? 16 : 40
  const width = Math.max(0, Math.min(MAX_WIDTH, vw - margin * 2, ((vh - margin * 2 - chrome) * 16) / 10))
  return { left: (vw - width) / 2, top: (vh - ((width * 10) / 16 + chrome)) / 2, width }
}

interface PreviewProps {
  name: string
  host: string
  look: string | null | undefined
  content: MockContent
}

/**
 * The blog's preview on its page. Clicking it grows it into a large window
 * over the page; clicking anywhere, Escape or the close button shrinks it back.
 */
export function BlogPreview({ name, host, look, content }: PreviewProps) {
  const { layer } = useV2()
  const frame = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <div ref={frame} className={`zoomable${open ? ' lifted' : ''}`}>
        <BlogBrowser host={host} look={look} content={content} />
        <button
          type="button"
          className="zoomhit"
          aria-label={`Enlarge the preview of ${name}`}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
      </div>
      {open && layer && (
        <Enlarged from={frame} name={name} host={host} look={look} content={content} layer={layer} onClose={() => setOpen(false)} />
      )}
    </>
  )
}

interface EnlargedProps extends PreviewProps {
  /** The small preview: where the window grows from and shrinks back to. */
  from: RefObject<HTMLDivElement | null>
  layer: HTMLElement
  /** Called once the window is back in place. */
  onClose: () => void
}

function Enlarged({ from, name, host, look, content, layer, onClose }: EnlargedProps) {
  const box = useRef<HTMLDivElement>(null)
  const shade = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const chrome = useRef(0)
  const left = useRef(false)
  const done = useRef(onClose)
  useEffect(() => {
    done.current = onClose
  })

  // Grow out of the small preview, before the first paint so it never flashes at full size.
  useLayoutEffect(() => {
    const el = box.current
    const src = from.current
    if (!el || !src) return
    const start = src.getBoundingClientRect()
    chrome.current = chromeOf(start)
    const end = bigBox(chrome.current)
    Object.assign(el.style, frameOf(end))
    if (!reducedMotion()) el.animate([frameOf(start), frameOf(end)], { duration: GROW_MS, easing: EASE })
  }, [from])

  useEffect(() => {
    const onResize = () => {
      if (box.current && !left.current) Object.assign(box.current.style, frameOf(bigBox(chrome.current)))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const close = useCallback(() => {
    if (left.current) return
    left.current = true
    shade.current?.classList.add('out')
    const el = box.current
    const src = from.current
    if (!el || !src || reducedMotion()) return done.current()
    const now = el.getBoundingClientRect()
    const back = src.getBoundingClientRect()
    el.animate([frameOf(now), frameOf(back)], { duration: SHRINK_MS, easing: EASE, fill: 'forwards' })
    // A timer, not the animation's end: a background tab can hold animations back.
    window.setTimeout(() => done.current(), SHRINK_MS)
  }, [from])

  useFocusTrap(box, { enabled: true, released: left, onEscape: close })

  // Focus the close button, keep the page still, and hand focus back to the
  // preview on the way out (a click doesn't focus a button in every browser).
  useEffect(() => {
    const opener = from.current?.querySelector<HTMLElement>('.zoomhit') ?? null
    closeBtn.current?.focus({ preventScroll: true })
    const unlock = lockScroll()
    return () => {
      unlock()
      restoreFocus(opener)
    }
  }, [from])

  return createPortal(
    <div className="zoomview" onClick={close}>
      <div ref={shade} className="zoomshade" />
      <div ref={box} className="zoombox" role="dialog" aria-modal="true" aria-label={`Preview of ${name}`} tabIndex={-1}>
        <BlogBrowser host={host} look={look} content={content} />
        <button ref={closeBtn} type="button" className="ib zoomx" aria-label="Close the preview" onClick={close}>
          <Icon name="x" small />
        </button>
      </div>
    </div>,
    layer,
  )
}
