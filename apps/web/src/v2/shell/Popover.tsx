import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useV2 } from './V2Context'

interface PopoverProps {
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
  label: string
  children: ReactNode
  /**
   * `menu` (the default): a list of items moved through with the arrow keys;
   * Tab closes it. `dialog`: a small panel with its own controls (a field,
   * toggles) that Tab moves through; it closes when Tab leaves either end or
   * focus moves somewhere else on the page.
   */
  kind?: 'menu' | 'dialog'
  className?: string
}

const ITEM = '[role=menuitem],[role=menuitemradio]'

/**
 * A small menu anchored under a button. It renders into the v2 layer (inside
 * the `.v2` root, outside the page), positioned in viewport coordinates. It
 * closes on an outside click, Escape or Tab (focus returns to the button),
 * scroll or resize; the arrow keys move between items.
 */
export function Popover({ anchorRef, onClose, label, children, kind = 'menu', className }: PopoverProps) {
  const { layer } = useV2()
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const pop = ref.current
    if (!anchor || !pop) return
    const r = anchor.getBoundingClientRect()
    const left = Math.max(12, Math.min(r.left, window.innerWidth - pop.offsetWidth - 12))
    let top = r.bottom + 8
    if (top + pop.offsetHeight > window.innerHeight - 12) top = Math.max(12, r.top - pop.offsetHeight - 8)
    setPosition({ left, top })
  }, [anchorRef, layer])

  // Focus once visible (a visibility:hidden element can't take focus).
  const placed = position !== null
  useEffect(() => {
    if (!placed) return
    const pop = ref.current
    const first = kind === 'dialog' ? 'button:not(:disabled), input:not(:disabled)' : ITEM
    const item =
      pop?.querySelector<HTMLElement>(`${ITEM}[aria-checked=true]`) ?? pop?.querySelector<HTMLElement>(first)
    item?.focus({ preventScroll: true })
  }, [placed, kind])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (ref.current?.contains(target) || anchorRef.current?.contains(target)) return
      onClose()
    }
    const onEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClose()
      anchorRef.current?.focus()
    }
    const onResize = () => onClose()
    // Close only when something that moves the button scrolls, not a list inside the menu.
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && anchorRef.current && !e.target.contains(anchorRef.current)) return
      onClose()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onEscape)
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onEscape)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [anchorRef, onClose])

  // Only keys pressed inside the menu move focus, so the rest of the page keeps its arrows.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (kind === 'dialog') {
      // Tab moves through the panel; past either end it closes, back to its button.
      if (e.key !== 'Tab') return
      const all = [...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? [])]
      const edge = e.shiftKey ? all[0] : all[all.length - 1]
      if (document.activeElement !== edge) return
      e.preventDefault()
      onClose()
      anchorRef.current?.focus()
      return
    }
    if (e.key === 'Tab') {
      // The menu lives at the end of the page; send focus back to its button.
      e.preventDefault()
      onClose()
      anchorRef.current?.focus()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(ITEM) ?? [])]
    if (!items.length) return
    e.preventDefault()
    const at = items.indexOf(document.activeElement as HTMLElement)
    const last = items.length - 1
    const next =
      e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : e.key === 'ArrowDown' ? (at < 0 || at === last ? 0 : at + 1)
      : at <= 0 ? last : at - 1
    items[next].focus()
  }

  // A dialog panel closes when focus goes elsewhere on the page (a screen
  // reader moving on, a click on another control). Focus that goes nowhere (a
  // control inside it going away) leaves it open.
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (kind !== 'dialog') return
    const to = e.relatedTarget as Node | null
    if (!to || ref.current?.contains(to) || anchorRef.current?.contains(to)) return
    onClose()
  }

  if (!layer) return null
  return createPortal(
    <div
      ref={ref}
      className={className ? `pop ${className}` : 'pop'}
      role={kind}
      aria-label={label}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      style={position ? { left: position.left, top: position.top } : { visibility: 'hidden', left: 0, top: 0 }}
    >
      {children}
    </div>,
    layer,
  )
}
