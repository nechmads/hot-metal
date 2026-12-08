import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Icon } from '../../icons'
import { describeWhere, locate, PREFIX_CHARS, tidy, type FeedbackAnchor } from './feedback'
import type { FeedbackState } from './useFeedback'

/** Blocks a location is counted in: a whole list or quote counts as one paragraph. */
const BLOCKS = 'p, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, pre, table'
const HEADINGS = /^H[1-6]$/
const WORD = /[\p{L}\p{N}'’_-]/u

/** The CSS highlight names (styled in v2.css with `::highlight()`). */
const HL_NOTES = 'v2-fb'
const HL_ON = 'v2-fb-on'

/** Highlights need the CSS Custom Highlight API (every current browser has it). */
const canHighlight = () => typeof Highlight !== 'undefined' && typeof CSS !== 'undefined' && 'highlights' in CSS

function textNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const out: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text)
  return out
}

/** How many characters of the draft's text come before a point in it. */
function offsetOf(root: Node, node: Node, offset: number): number {
  const r = document.createRange()
  r.setStart(root, 0)
  r.setEnd(node, offset)
  return r.toString().length
}

/** The range covering characters [start, end) of the draft's text. */
function rangeAt(nodes: Text[], start: number, end: number): Range | null {
  let pos = 0
  let from: [Text, number] | null = null
  for (const n of nodes) {
    const len = n.data.length
    if (!from && start < pos + len) from = [n, start - pos]
    if (from && end <= pos + len) {
      const r = document.createRange()
      r.setStart(...from)
      r.setEnd(n, end - pos)
      return r
    }
    pos += len
  }
  return null
}

/** The outermost block (paragraph, list item, heading…) a node sits in. */
function blockOf(root: HTMLElement, node: Node): HTMLElement | null {
  let el = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(BLOCKS) ?? null
  while (el) {
    const outer = el.parentElement?.closest<HTMLElement>(BLOCKS)
    if (!outer || !root.contains(outer)) break
    el = outer
  }
  return el && root.contains(el) ? el : null
}

/** "Paragraph 2 under “Why now”" for the block a node is in. */
function whereOf(root: HTMLElement, node: Node): string {
  const block = blockOf(root, node)
  if (!block) return describeWhere({ kind: 'text', heading: null, index: 1 })
  if (HEADINGS.test(block.tagName)) return describeWhere({ kind: 'heading', heading: block.textContent ?? '', index: 0 })
  const all = [...root.querySelectorAll<HTMLElement>(BLOCKS)].filter((el) => blockOf(root, el) === el)
  let index = 0
  let heading: string | null = null
  for (const el of all.slice(0, all.indexOf(block) + 1)) {
    if (HEADINGS.test(el.tagName)) {
      heading = el.textContent ?? ''
      index = 0
    } else index++
  }
  // In a list, say which item (the top-level one, for a nested list).
  if (block.tagName === 'UL' || block.tagName === 'OL') {
    let item = (node instanceof Element ? node : node.parentElement)?.closest('li') ?? null
    while (item && item.parentElement !== block) item = item.parentElement?.closest('li') ?? null
    if (item) return describeWhere({ kind: 'item', heading, index: [...block.children].indexOf(item) + 1 })
  }
  return describeWhere({ kind: 'text', heading, index })
}

/** Turns a selection inside the draft into an anchor, without the spaces at either end. */
function anchorFor(root: HTMLElement, range: Range): { anchor: FeedbackAnchor; where: string } | null {
  const nodes = textNodes(root)
  const full = nodes.map((n) => n.data).join('')
  // Blocks sit next to each other with nothing between their text, so a word
  // only continues inside the same block.
  const ends: number[] = []
  nodes.reduce((pos, n) => (ends.push(pos + n.data.length), pos + n.data.length), 0)
  const blockAt = (at: number) => {
    const i = ends.findIndex((end) => at < end)
    return i < 0 ? null : blockOf(root, nodes[i])
  }
  const sameWord = (a: number, b: number) => WORD.test(full[a]) && WORD.test(full[b]) && blockAt(a) === blockAt(b)
  let start = offsetOf(root, range.startContainer, range.startOffset)
  let end = offsetOf(root, range.endContainer, range.endOffset)
  while (start < end && /\s/.test(full[start])) start++
  while (end > start && /\s/.test(full[end - 1])) end--
  if (start === end) return null
  // A selection that cuts a word takes the whole word, so the quote reads cleanly.
  while (start > 0 && sameWord(start - 1, start)) start--
  while (end < full.length && sameWord(end - 1, end)) end++
  const trimmed = rangeAt(nodes, start, end)
  return {
    anchor: { quote: full.slice(start, end), start, prefix: full.slice(Math.max(0, start - PREFIX_CHARS), start) },
    where: whereOf(root, trimmed?.startContainer ?? range.startContainer),
  }
}

function rectWithin(r: DOMRect, box: DOMRect) {
  return { top: r.top - box.top, bottom: r.bottom - box.top, left: r.left - box.left, right: r.right - box.left }
}

const pointIn = (x: number, y: number, r: DOMRect) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom

const BOX_W = 320
/** The "Comment" button's height (v2.css `.fbpick`). */
const PICK_H = 32

/** Writing or changing one note, under the passage it's about. */
function NoteBox({
  top,
  left,
  initial,
  quote,
  existing,
  onKeep,
  onClose,
  onDelete,
}: {
  top: number
  left: number
  initial: string
  quote: string
  existing: boolean
  /** Stores the text (adds the note, or changes it) without closing the box. */
  onKeep: (text: string) => void
  /** Closes the box; `refocus` when the keyboard closed it, so focus goes to the note's mark. */
  onClose: (refocus: boolean) => void
  onDelete: () => void
}) {
  const [text, setText] = useState(initial)
  const ref = useRef<HTMLFormElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  /** Saved, cancelled or removed: nothing left to keep. */
  const settled = useRef(false)
  const latest = useRef({ text, onKeep, onClose })
  latest.current = { text, onKeep, onClose }

  /** Keeps typed text that isn't stored yet (an untouched or empty box keeps nothing). */
  const keep = useCallback(() => {
    const { text: t, onKeep: store } = latest.current
    if (settled.current) return
    settled.current = true
    if (t.trim() && t !== initial) store(t.trim())
  }, [initial])
  // Closing any other way (another note opened, the draft reloading, leaving
  // feedback mode) keeps what was typed too.
  // (StrictMode mounts twice in development, so a remount starts unsettled again.)
  useEffect(() => {
    settled.current = false
    return keep
  }, [keep])

  const fit = () => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`
  }
  useLayoutEffect(fit, [])
  useEffect(() => {
    const el = input.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.setSelectionRange(el.value.length, el.value.length)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [])

  // A click elsewhere keeps what was typed and closes the box. A click on a
  // note's mark is left to the mark, which opens or closes notes itself.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element
      if (ref.current?.contains(target) || target.closest?.('.fbmark')) return
      keep()
      latest.current.onClose(false)
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [keep])

  const submit = () => {
    if (!text.trim()) {
      settled.current = true
      return existing ? onDelete() : onClose(false)
    }
    keep()
    onClose(true)
  }
  const cancel = () => {
    settled.current = true
    onClose(true)
  }

  return (
    <form
      ref={ref}
      className="fbbox"
      style={{ top, left }}
      aria-label="Note"
      // Tabbing out (to Send feedback, say) keeps the note, as a click elsewhere does.
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null
        if (!to || ref.current?.contains(to) || (to as Element).closest?.('.fbmark')) return
        keep()
        onClose(false)
      }}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <textarea
        ref={input}
        rows={2}
        value={text}
        placeholder="What should change here?"
        aria-label={`Your note on “${quote.length > 80 ? `${quote.slice(0, 80)}…` : quote}”`}
        onChange={(e) => {
          setText(e.target.value)
          fit()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            cancel()
          }
        }}
      />
      <div className="fbbtns">
        {existing && (
          <button
            type="button"
            className="ib"
            aria-label="Remove this note"
            title="Remove"
            onClick={() => {
              settled.current = true
              onDelete()
            }}
          >
            <Icon name="trash" small />
          </button>
        )}
        <span className="grow" />
        <button type="button" className="vbtn ghost sm" onClick={cancel}>
          Cancel
        </button>
        <button type="submit" className="vbtn solid sm" disabled={!text.trim() && !existing}>
          {existing ? 'Save' : 'Add note'}
        </button>
      </div>
    </form>
  )
}

interface DraftFeedbackProps {
  /** The rendered draft (`.vprose`). */
  root: RefObject<HTMLDivElement | null>
  /** The page the marks and boxes are placed in (`.doc`, positioned). */
  article: RefObject<HTMLElement | null>
  feedback: FeedbackState
  version: number
}

interface Pick {
  range: Range
  top: number
  left: number
}

interface NewNote {
  anchor: FeedbackAnchor
  excerpt: string
  where: string
  range: Range
}

interface Mark {
  id: string
  n: number
  top: number
  /** Where a note's box goes: under its passage. */
  boxTop: number
  boxLeft: number
}

/**
 * Feedback mode over the draft: select text with the mouse and a box for the
 * note opens under it (a touch or keyboard selection gets a "Comment" button
 * that opens the box). Notes show as highlights with a numbered mark
 * in the margin; clicking either opens the note again.
 */
export function DraftFeedback({ root, article, feedback, version }: DraftFeedbackProps) {
  const { notes, openId, setOpenId, setMissing, add, update, remove } = feedback
  const [pick, setPick] = useState<Pick | null>(null)
  const [pending, setPending] = useState<NewNote | null>(null)
  const [pendingBox, setPendingBox] = useState<{ top: number; left: number } | null>(null)
  const [marks, setMarks] = useState<Mark[]>([])
  /** Bumped when the draft re-renders or changes size, so places are measured again. */
  const [layout, setLayout] = useState(0)
  const ranges = useRef(new Map<string, Range>())
  /** The note a new note's box just added (its id comes back from `add`). */
  const keptId = useRef<string | null>(null)
  /** A note whose box the keyboard closed: its mark takes focus once drawn. */
  const [refocusId, setRefocusId] = useState<string | null>(null)
  useEffect(() => {
    if (!refocusId) return
    const mark = article.current?.querySelector<HTMLElement>(`.fbmark[data-note="${refocusId}"]`)
    if (!mark) return
    setRefocusId(null)
    mark.focus({ preventScroll: true })
  }, [refocusId, marks, article])

  const place = useCallback((range: Range) => {
    const box = article.current?.getBoundingClientRect()
    if (!box) return null
    const rects = [...range.getClientRects()].filter((r) => r.width > 0)
    if (!rects.length) return null
    const first = rectWithin(rects[0], box)
    const lastRect = rectWithin(rects[rects.length - 1], box)
    const bottom = Math.max(...rects.map((r) => r.bottom)) - box.top
    const width = article.current?.clientWidth ?? BOX_W
    const left = Math.max(8, Math.min(first.left, width - Math.min(BOX_W, width - 16) - 8))
    return { first, lastRect, bottom, left }
  }, [article])

  // Measure again when the draft re-renders or the pane changes width.
  useEffect(() => {
    const el = root.current
    const page = article.current
    if (!el || !page) return
    let frame = 0
    const bump = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setLayout((n) => n + 1))
    }
    const mo = new MutationObserver(bump)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    const ro = new ResizeObserver(bump)
    ro.observe(page)
    return () => {
      cancelAnimationFrame(frame)
      mo.disconnect()
      ro.disconnect()
    }
  }, [root, article])

  // Find each note's passage, highlight it, and place its mark.
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const nodes = textNodes(el)
    const full = nodes.map((n) => n.data).join('')
    const found = new Map<string, Range>()
    for (const note of notes) {
      const at = locate(full, note.anchor)
      const r = at === null ? null : rangeAt(nodes, at, at + note.anchor.quote.length)
      if (r) found.set(note.id, r)
    }
    ranges.current = found
    setMissing(notes.filter((n) => !found.has(n.id)).map((n) => n.id))

    const next: Mark[] = []
    let lastTop = -Infinity
    notes.forEach((note, i) => {
      const r = found.get(note.id)
      const at = r && place(r)
      if (!at) return
      // Marks on the same line stack instead of covering each other.
      const top = Math.max(at.first.top, lastTop + 24)
      lastTop = top
      next.push({ id: note.id, n: i + 1, top, boxTop: at.bottom + 8, boxLeft: at.left })
    })
    setMarks(next)
    if (pending) {
      const at = place(pending.range)
      setPendingBox(at ? { top: at.bottom + 8, left: at.left } : null)
    }
  }, [notes, layout, pending, place, root, setMissing])

  // Paint the highlights: every note, and the open one (or the new one) brighter.
  useEffect(() => {
    if (!canHighlight()) return
    const on = openId ? ranges.current.get(openId) : pending?.range
    const rest = [...ranges.current.entries()].filter(([id]) => id !== openId).map(([, r]) => r)
    CSS.highlights.set(HL_NOTES, new Highlight(...rest))
    if (on) CSS.highlights.set(HL_ON, new Highlight(on))
    else CSS.highlights.delete(HL_ON)
  }, [marks, openId, pending])
  useEffect(
    () => () => {
      if (!canHighlight()) return
      CSS.highlights.delete(HL_NOTES)
      CSS.highlights.delete(HL_ON)
    },
    [],
  )

  /** Where the "Comment" button goes for a selection. */
  const pickFor = useCallback(
    (range: Range): Pick | null => {
      const at = place(range)
      if (!at) return null
      const width = article.current?.clientWidth ?? 0
      const left = Math.max(8, Math.min(at.lastRect.right - 24, width - 120))
      // Under the selection's end, unless the feedback tray (or the screen's edge) would cover it.
      const pageTop = article.current?.getBoundingClientRect().top ?? 0
      const floor = document.querySelector('.v2 .fbtray')?.getBoundingClientRect().top ?? window.innerHeight
      const below = at.lastRect.bottom + 6
      const fits = pageTop + below + PICK_H + 8 <= Math.min(floor, window.innerHeight)
      return { range, top: fits ? below : at.first.top - PICK_H - 6, left: fits ? left : Math.max(8, Math.min(at.first.left, width - 120)) }
    },
    [place, article],
  )
  // The button moves with its passage when the draft re-renders or changes size.
  useLayoutEffect(() => setPick((p) => p && pickFor(p.range)), [layout, pickFor])

  /** Opens the box for a new note on `range` (snapped to whole words). */
  const startNote = (range: Range) => {
    const el = root.current
    if (!el) return
    setPick(null)
    const made = anchorFor(el, range)
    if (!made) return
    const snapped = rangeAt(textNodes(el), made.anchor.start, made.anchor.start + made.anchor.quote.length) ?? range
    // The selection's text has line breaks between paragraphs (a range's own text doesn't),
    // so read it from the selection once it covers the whole words.
    const sel = document.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(snapped)
    const excerpt = tidy(sel?.toString() ?? '') || made.anchor.quote
    sel?.removeAllRanges()
    setOpenId(null)
    setPending({ ...made, excerpt, range: snapped })
  }
  const startRef = useRef(startNote)
  startRef.current = startNote

  // A mouse selection in the draft opens a note's box right away, so the place
  // to type is under the text (not the tray's whole-draft box). Touch and
  // keyboard selections get a "Comment" button instead: a box would take the
  // focus while the selection's handles (or Shift+arrows) are still moving it.
  // Touch selections are followed through selectionchange; a touch that
  // scrolls ends in pointercancel, not pointerup.
  useEffect(() => {
    /** A pointer went down in the draft (a tap may open a highlighted note). */
    let inside = false
    /** A mouse button is held in the draft: the selection is still growing. */
    let down = false
    let timer = 0
    let upTimer = 0
    const check = (open: boolean) => {
      const el = root.current
      const sel = document.getSelection()
      if (!el || !sel || sel.rangeCount === 0 || sel.isCollapsed) return setPick(null)
      const range = sel.getRangeAt(0)
      if (!el.contains(range.startContainer) || !el.contains(range.endContainer) || !range.toString().trim())
        return setPick(null)
      if (open) startRef.current(range.cloneRange())
      else setPick(pickFor(range.cloneRange()))
    }
    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => check(false), 150)
    }
    const onDown = (e: PointerEvent) => {
      inside = !!root.current?.contains(e.target as Node)
      // The main button only: a right-click (or Ctrl-click on a Mac) is for the context menu.
      down = inside && e.pointerType === 'mouse' && e.button === 0 && !e.ctrlKey
    }
    const onCancel = () => {
      inside = false
      down = false
      schedule()
    }
    const onUp = (e: PointerEvent) => {
      if (!inside) return
      const mouse = down
      inside = false
      down = false
      const sel = document.getSelection()
      // A plain click on a highlighted passage opens its note.
      if (!sel || sel.isCollapsed) {
        for (const [id, r] of ranges.current) {
          if ([...r.getClientRects()].some((rect) => pointIn(e.clientX, e.clientY, rect))) {
            setOpenId(id)
            return
          }
        }
      }
      // Its own timer: a late selectionchange (rescheduling `timer`) mustn't cancel it.
      window.clearTimeout(upTimer)
      upTimer = window.setTimeout(() => check(mouse), 0)
    }
    const onChange = () => {
      if (!down) schedule()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onCancel)
    document.addEventListener('selectionchange', onChange)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(upTimer)
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointercancel', onCancel)
      document.removeEventListener('selectionchange', onChange)
    }
  }, [root, pickFor, setOpenId])

  const open = openId ? notes.find((n) => n.id === openId) : undefined
  const openMark = open ? marks.find((m) => m.id === open.id) : undefined

  return (
    <>
      {marks.map((m) => (
        <button
          key={m.id}
          type="button"
          className={`fbmark${m.id === openId ? ' on' : ''}`}
          data-note={m.id}
          style={{ top: m.top }}
          aria-label={`Note ${m.n}`}
          aria-expanded={m.id === openId}
          onClick={() => {
            setPending(null)
            setOpenId(m.id === openId ? null : m.id)
          }}
        >
          {m.n}
        </button>
      ))}
      {pick && !pending && !open && (
        <button
          type="button"
          className="fbpick"
          style={{ top: pick.top, left: pick.left }}
          // Keep the selection: a click would otherwise clear it first.
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => startNote(pick.range)}
        >
          <Icon name="comment" small /> Comment
        </button>
      )}
      {pending && pendingBox && (
        <NoteBox
          key="new"
          top={pendingBox.top}
          left={pendingBox.left}
          initial=""
          quote={pending.excerpt}
          existing={false}
          onKeep={(text) => {
            keptId.current = add(version, { anchor: pending.anchor, excerpt: pending.excerpt, where: pending.where, text })
          }}
          onClose={(refocus) => {
            setPending(null)
            // Focus goes to the new note's mark once it's drawn.
            if (refocus && keptId.current) setRefocusId(keptId.current)
            keptId.current = null
          }}
          onDelete={() => setPending(null)}
        />
      )}
      {open && openMark && (
        <NoteBox
          key={open.id}
          top={openMark.boxTop}
          left={openMark.boxLeft}
          initial={open.text}
          quote={open.excerpt}
          existing
          onKeep={(text) => update(open.id, text)}
          onClose={(refocus) => {
            setOpenId(null)
            if (refocus) setRefocusId(open.id)
          }}
          onDelete={() => remove(open.id)}
        />
      )}
    </>
  )
}
