import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { lockScroll, restoreFocus } from './scrollLock'
import { useFocusTrap } from './useFocusTrap'
import { useV2 } from './V2Context'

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

  useFocusTrap(box, {
    enabled: !!layer,
    released: left,
    onEscape: () => {
      if (canDismiss.current) close()
    },
  })

  // Focus in, and back out to the opener on the way out. The opener is read
  // on the first render, before anything here takes focus (effects can run
  // twice in development).
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    if (!layer) return
    const el = box.current
    // A disabled button can't take focus, and focus left outside would escape the dialog.
    ;(el?.querySelector<HTMLElement>('[data-autofocus]:not(:disabled)') ?? el)?.focus({ preventScroll: true })
    const unlock = lockScroll()
    return () => {
      unlock()
      restoreFocus(opener)
    }
  }, [layer, opener])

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
