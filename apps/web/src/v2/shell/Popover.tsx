import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useV2 } from './V2Context'

interface PopoverProps {
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
  label: string
  children: ReactNode
}

const ITEM = '[role=menuitem],[role=menuitemradio]'

/**
 * A small menu anchored under a button. It renders into the v2 layer (inside
 * the `.v2` root, outside the page), positioned in viewport coordinates. It
 * closes on an outside click, Escape or Tab (focus returns to the button),
 * scroll or resize; the arrow keys move between items.
 */
export function Popover({ anchorRef, onClose, label, children }: PopoverProps) {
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
    const item =
      pop?.querySelector<HTMLElement>(`${ITEM}[aria-checked=true]`) ?? pop?.querySelector<HTMLElement>(ITEM)
    item?.focus({ preventScroll: true })
  }, [placed])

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

  if (!layer) return null
  return createPortal(
    <div
      ref={ref}
      className="pop"
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      style={position ? { left: position.left, top: position.top } : { visibility: 'hidden', left: 0, top: 0 }}
    >
      {children}
    </div>,
    layer,
  )
}
