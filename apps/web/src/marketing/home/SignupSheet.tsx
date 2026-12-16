import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react'
import { Link } from 'react-router'
import { savePendingIdea } from '@/lib/pending-idea'
import { Close } from '../icons'

type SignupSheetProps = {
  /** The idea to quote back; null keeps the sheet closed, '' opens it with no quote. */
  idea: string | null
  onClose: () => void
}

/**
 * The sign-up sheet every box opens (a native modal dialog, so the page behind
 * it is inert and Escape closes it). With an idea typed it quotes it back; the
 * account link stores the idea so the first story can start from it.
 */
export function SignupSheet({ idea, onClose }: SignupSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const goRef = useRef<HTMLAnchorElement>(null)
  const open = idea !== null
  const text = idea ?? ''

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    // The attribute, not the property: without <dialog> support `open` is undefined.
    const isOpen = dialog.hasAttribute('open')
    if (open && !isOpen) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
      goRef.current?.focus()
    } else if (!open && isOpen) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  const close = () => {
    const dialog = dialogRef.current
    if (dialog && typeof dialog.close === 'function') {
      dialog.close() // fires `close`, which calls onClose
      return
    }
    dialog?.removeAttribute('open')
    onClose()
  }

  // A click on the dimmed page (outside the card) closes it.
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current
    if (!dialog || e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  }

  // Keep Tab inside the sheet (the native modal already makes the page behind it inert).
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== 'Tab' || !dialogRef.current) return
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled])'))
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last?.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first?.focus()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="su"
      id="signup"
      aria-labelledby="su-h"
      aria-describedby={text ? 'su-d' : undefined}
      onClose={onClose}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <h2 className="su-h" id="su-h">You’re two clicks from your first story.</h2>
      {text ? (
        <div className="su-idea" id="su-d">
          <p className="su-q ph-no-capture">“{text}”</p>
          <span className="su-keep">We’ll keep it for your first story.</span>
        </div>
      ) : null}
      <Link ref={goRef} className="btn btn-p lg su-go" to="/sign-up" onClick={() => savePendingIdea(text)}>
        Create your free account
      </Link>
      <p className="su-fine">Free plan. No credit card needed.</p>
      <button type="button" className="su-x" aria-label="Close" onClick={close}>
        <Close />
      </button>
    </dialog>
  )
}
