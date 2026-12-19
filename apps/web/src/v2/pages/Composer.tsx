import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { Icon } from '../icons'
import { stagger } from '../lib/stagger'
import { useStartBlog } from './blogs/useStartBlog'
import { Popover } from '../shell/Popover'
import { BlogAvatar } from '../shell/ScopeSwitcher'
import { useV2 } from '../shell/V2Context'
import { takePendingIdea } from '@/lib/pending-idea'

const PHRASES = [
  'why tool fatigue keeps getting worse',
  'what I learned shipping my first AI agent',
  'a take on this week’s AI news',
  'the case for writing specs before code',
]

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Types and erases example topics in the empty composer. */
function useTyper(paused: boolean) {
  const [text, setText] = useState('')
  useEffect(() => {
    if (paused) return
    if (reducedMotion()) {
      setText(PHRASES[0])
      return
    }
    let phrase = 0
    let length = 0
    let dir = 1
    let timer = 0
    const tick = () => {
      const s = PHRASES[phrase]
      length += dir
      setText(s.slice(0, length))
      if (dir > 0 && length >= s.length) {
        dir = -1
        timer = window.setTimeout(tick, 1800)
      } else if (dir < 0 && length <= 0) {
        dir = 1
        phrase = (phrase + 1) % PHRASES.length
        timer = window.setTimeout(tick, 350)
      } else {
        timer = window.setTimeout(tick, dir > 0 ? 42 + Math.random() * 40 : 18)
      }
    }
    timer = window.setTimeout(tick, 600)
    return () => clearTimeout(timer)
  }, [paused])
  return paused ? '' : text
}

/** Where a new story will go when written from "All blogs": a blog, or none. */
function DestinationButton({ dest, onChange }: { dest: string; onChange: (dest: string) => void }) {
  const { pubs } = useV2()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const pub = pubs?.find((p) => p.id === dest) ?? null
  const choose = (value: string) => {
    onChange(value)
    setOpen(false)
    anchor.current?.focus()
  }
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="destbtn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="faint">For</span>
        {pub ? (
          <BlogAvatar pub={pub} small />
        ) : (
          <span className="av sm blank">
            <Icon name="copy" small />
          </span>
        )}
        {pub ? pub.name : 'No blog'}
        <Icon name="down" small />
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="Where it will go">
          <div className="cap" aria-hidden="true">Where it will go</div>
          <button type="button" role="menuitemradio" aria-checked={!pub} onClick={() => choose('none')}>
            <span className="av blank">
              <Icon name="copy" small />
            </span>
            No blog, just write
            {!pub && (
              <span className="tk">
                <Icon name="check" small />
              </span>
            )}
          </button>
          <div className="sep" role="separator" />
          {pubs?.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={dest === p.id}
              onClick={() => choose(p.id)}
            >
              <BlogAvatar pub={p} />
              {p.name}
              {dest === p.id && (
                <span className="tk">
                  <Icon name="check" small />
                </span>
              )}
            </button>
          ))}
        </Popover>
      )}
    </>
  )
}

interface ComposerProps {
  /** Start a story about the topic, on a blog or none. */
  onStart: (topic: string, publicationId: string | null) => void
  /** This composer's story is being created. */
  starting: boolean
  /** Something else is starting; don't start a second story. */
  disabled: boolean
  onIdeas: () => void
}

/**
 * "What do you want to write about?" Sending creates a story (on the chosen
 * blog, or none) and opens the writing room, where the topic becomes the
 * first message to the writing partner.
 */
export function Composer({ onStart, starting, disabled, onIdeas }: ComposerProps) {
  const { pubs, scope } = useV2()
  const startBlog = useStartBlog()
  const location = useLocation()
  const [value, setValue] = useState('')
  const [dest, setDest] = useState('none')
  const input = useRef<HTMLTextAreaElement>(null)
  const typed = useTyper(value.length > 0)
  // Only a loaded, empty list means "no blogs"; null is loading or a failed load.
  const noBlogs = pubs !== null && pubs.length === 0

  // "All blogs" starts new stories with no blog; one blog starts them there.
  useEffect(() => setDest(scope === 'all' ? 'none' : scope), [scope])

  // "New story" elsewhere sends the writer here with the composer focused.
  const compose = (location.state as { compose?: boolean } | null)?.compose
  useEffect(() => {
    if (compose) input.current?.focus()
  }, [compose])

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (!value.trim() || disabled) return
    const pub = pubs?.find((p) => p.id === dest)
    onStart(value, pub ? pub.id : null)
  }

  const prefill = (text: string) => {
    setValue(text)
    requestAnimationFrame(() => {
      const el = input.current
      if (!el) return
      el.focus()
      el.setSelectionRange(text.length, text.length)
    })
  }

  // An idea typed into the marketing page's box before sign-up opens here,
  // ready to send. Read once on mount; takePendingIdea clears it.
  useEffect(() => {
    const pending = takePendingIdea()
    if (pending) prefill(pending)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, [])

  return (
    <>
      <form
        className={`composer st${starting ? ' starting' : ''}`}
        style={stagger(1)}
        autoComplete="off"
        onSubmit={submit}
        aria-busy={starting}
      >
        <span className="typer" aria-hidden="true">
          {typed}
        </span>
        <label className="sr" htmlFor="v2-composer">
          Story topic
        </label>
        <textarea
          id="v2-composer"
          className="ph-no-capture"
          ref={input}
          rows={2}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
          }}
        />
        <div className="cfoot">
          {noBlogs ? (
            <span className="hint">
              <Icon name="chat" small /> We’ll talk it through, then I’ll draft it.
            </span>
          ) : pubs && scope === 'all' ? (
            <DestinationButton dest={dest} onChange={setDest} />
          ) : (
            <span />
          )}
          <button
            className={`send${value.trim() ? ' ready' : ''}${starting ? ' busy' : ''}`}
            type="submit"
            aria-label={starting ? 'Starting your story' : 'Start writing'}
            disabled={disabled}
          >
            <Icon name="up" />
          </button>
        </div>
      </form>
      <div className="chips st" style={stagger(2)}>
        <button type="button" className="chip" onClick={() => prefill('React to this: https://')}>
          <Icon name="link" small />
          React to a link
        </button>
        <button type="button" className="chip" onClick={() => prefill('From my notes: ')}>
          <Icon name="notes" small />
          Start from my notes
        </button>
        <button
          type="button"
          className="chip"
          onClick={() => (noBlogs ? startBlog() : onIdeas())}
        >
          <Icon name="spark" small />
          Give me ideas
        </button>
      </div>
    </>
  )
}
