import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useV2 } from './V2Context'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
/** Controls taken out of the Tab order (a link that's off while publishing). */
const SKIP = '[tabindex="-1"]'
const LEAVE_MS = 220

interface DialogProps {
  /** The id of the dialog's heading. */
  labelledBy: string
  /** Called once the dialog has animated out. */
  onClose: () => void
  /** False while something must not be interrupted: Escape and the backdrop do nothing. */
  dismissable?: boolean
  /** Gets `close`, which animates the dialog out and then calls onClose. */
  children: (close: () => void) => ReactNode
}

/**
 * A modal over the page. It renders into the v2 layer, keeps Tab inside
 * itself, focuses the element marked `data-autofocus` (else the dialog itself,
 * so a screen reader reads its title), and gives focus back to what had it when
 * it closes.
 */
export function Dialog({ labelledBy, onClose, dismissable = true, children }: DialogProps) {
  const { layer } = useV2()
  const box = useRef<HTMLDivElement>(null)
  const [leaving, setLeaving] = useState(false)
  const done = useRef(onClose)
  useEffect(() => {
    done.current = onClose
  })

  const left = useRef(false)
  const close = useCallback(() => {
    if (left.current) return
    left.current = true
    setLeaving(true)
    const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(() => done.current(), quick ? 0 : LEAVE_MS)
  }, [])

  const canDismiss = useRef(dismissable)
  useEffect(() => {
    canDismiss.current = dismissable
  })

  // Keys are handled on the document, not the box: when the focused button
  // turns disabled, focus drops to <body> and the box would never hear them.
  useEffect(() => {
    if (!layer) return
    // Menus opened inside the dialog render outside the box.
    const inside = (n: EventTarget | null) =>
      n instanceof Node && (!!box.current?.contains(n) || (n instanceof Element && !!n.closest('.v2 .pop')))
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const el = box.current
      if (!el) return
      if (e.key === 'Escape') {
        // Escape that cancels an input method's composition isn't for the dialog.
        if (e.isComposing) return
        // A menu open inside the dialog closes first (it handles its own Escape).
        if (e.defaultPrevented || document.querySelector('.v2 .pop')) return
        e.stopPropagation()
        if (canDismiss.current) close()
        return
      }
      if (e.key !== 'Tab' || document.querySelector('.v2 .pop')) return
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.offsetParent !== null && !n.matches(SKIP))
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      const at = document.activeElement
      if (!inside(at) || at === el) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      } else if (e.shiftKey && at === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && at === last) {
        e.preventDefault()
        first.focus()
      }
    }
    // Focus that lands on the page behind (a click through, a script) comes back.
    const onFocusIn = (e: FocusEvent) => {
      if (!left.current && !inside(e.target)) box.current?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [layer, close])

  // Focus in, and back out to the opener on the way out.
  useEffect(() => {
    if (!layer) return
    const opener = document.activeElement as HTMLElement | null
    const el = box.current
    // A disabled button can't take focus, and focus left outside would escape the dialog.
    ;(el?.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)') ?? el)?.focus({ preventScroll: true })
    const root = document.documentElement
    const overflow = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = overflow
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [layer])

  if (!layer) return null
  return createPortal(
    <div
      className={`scrim${leaving ? ' out' : ''}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissable) close()
      }}
    >
      <div
        ref={box}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {children(close)}
      </div>
    </div>,
    layer,
  )
}
