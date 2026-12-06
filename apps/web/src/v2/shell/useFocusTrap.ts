import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
/** Controls taken out of the Tab order (a link that's off while publishing). */
const SKIP = '[tabindex="-1"]'

interface FocusTrapOptions {
  /** Off until the element is on the page. */
  enabled: boolean
  /** True once the modal is on its way out: focus may leave from then on. */
  released: RefObject<boolean>
  /** Escape, unless a menu inside the modal is open (it closes first). */
  onEscape: () => void
}

/**
 * Keeps keyboard focus inside a modal (`box`): Tab and Shift+Tab wrap around,
 * focus that lands on the page behind comes back, and Escape calls `onEscape`.
 * Keys are handled on the document, not the box: when the focused button turns
 * disabled, focus drops to <body> and the box would never hear them.
 */
export function useFocusTrap(box: RefObject<HTMLElement | null>, { enabled, released, onEscape }: FocusTrapOptions) {
  const escape = useRef(onEscape)
  useEffect(() => {
    escape.current = onEscape
  })

  useEffect(() => {
    if (!enabled) return
    // Menus opened inside the modal render outside the box.
    const inside = (n: EventTarget | null) =>
      n instanceof Node && (!!box.current?.contains(n) || (n instanceof Element && !!n.closest('.v2 .pop')))
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const el = box.current
      if (!el) return
      if (e.key === 'Escape') {
        // Escape that cancels an input method's composition isn't for the modal.
        if (e.isComposing) return
        // A menu open inside the modal closes first (it handles its own Escape).
        if (e.defaultPrevented || document.querySelector('.v2 .pop')) return
        e.stopPropagation()
        escape.current()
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
      if (!released.current && !inside(e.target)) box.current?.focus({ preventScroll: true })
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [enabled, box, released])
}
