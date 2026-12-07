import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { clampSplit, DEFAULT_SPLIT, MIN_CHAT_PX, MIN_DOC_PX } from '../../lib/split'

/** Arrow keys move the divider this far; with Shift, four times as far. */
const STEP_PX = 24

/** The room's --split, as the grid reads it. */
export const splitVar = (split: number) => `${(split * 100).toFixed(2)}%`

/**
 * The divider between the conversation and the draft. Drag it, or focus it and
 * use the arrow keys (Home and End go to either limit); a double-click or Enter
 * puts it back in the middle.
 *
 * While dragging it writes --split straight onto the room, so the conversation
 * and the draft don't re-render on every move; the new split is committed to
 * the room's state (and remembered) when the drag ends.
 */
export function SplitHandle({
  room,
  split,
  onChange,
  hidden,
}: {
  room: RefObject<HTMLDivElement | null>
  split: number
  onChange: (split: number) => void
  hidden: boolean
}) {
  // The split while a drag is under way, and whether the pointer has moved yet:
  // a plain click (or the first half of a double-click) mustn't rewrite the
  // remembered split with this room's clamped version of it.
  const live = useRef<number | null>(null)
  const moved = useRef(false)
  const width = () => room.current?.getBoundingClientRect().width ?? 0
  const at = (clientX: number) => {
    const rect = room.current?.getBoundingClientRect()
    if (!rect?.width) return split
    return clampSplit((clientX - rect.left) / rect.width, rect.width)
  }
  const show = (el: HTMLElement, next: number) => {
    room.current?.style.setProperty('--split', splitVar(next))
    el.setAttribute('aria-valuenow', String(Math.round(next * 100)))
  }
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (live.current === null) return
    const next = live.current
    live.current = null
    room.current?.classList.remove('dragging')
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (moved.current) onChange(next)
  }

  return (
    <div
      className="splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the conversation and the draft"
      aria-valuenow={Math.round(split * 100)}
      title="Drag to resize. Double-click to even out."
      tabIndex={hidden ? -1 : 0}
      hidden={hidden}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        live.current = clampSplit(split, width())
        moved.current = false
        room.current?.classList.add('dragging')
      }}
      onPointerMove={(e) => {
        if (live.current === null) return
        moved.current = true
        live.current = at(e.clientX)
        show(e.currentTarget, live.current)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={() => onChange(DEFAULT_SPLIT)}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        const rw = width()
        if (!rw) return
        const step = ((e.shiftKey ? 4 : 1) * STEP_PX) / rw
        // From where it shows: a remembered split may be past this room's limits.
        const now = clampSplit(split, rw)
        let next: number
        if (e.key === 'ArrowLeft') next = now - step
        else if (e.key === 'ArrowRight') next = now + step
        else if (e.key === 'Home') next = MIN_CHAT_PX / rw
        else if (e.key === 'End') next = 1 - MIN_DOC_PX / rw
        else if (e.key === 'Enter') next = DEFAULT_SPLIT
        else return
        e.preventDefault()
        onChange(clampSplit(next, rw))
      }}
    />
  )
}
