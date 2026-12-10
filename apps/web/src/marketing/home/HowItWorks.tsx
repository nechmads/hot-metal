import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Rv } from '../Rv'
import { Check, Globe, Pause, Play, Plus } from '../icons'
import { IS_CLIENT, cx, useInView, useReducedMotion } from '../hooks'

const DRAFT = [
  'I priced my first product at $9 a month because I was scared of the word no. It took a year, and one blunt customer, to learn that cheap wasn’t kind; it was just quiet.',
  'She ran a bookkeeping practice and told me the price made the product feel like a toy. Nobody had complained about $9.',
]
const DRAFT_STEP = 3
/** How long each step stays up while playing: long enough for its own entrance animation to settle. */
const STEP_MS = [3000, 3800, 3000, 0, 3400, 3000]
/** The draft step moves on this long after its text has finished streaming in. */
const DRAFT_HOLD_MS = 1300
const WORD_MS = 40
const CARET_LINGER_MS = 900

type Stream = {
  /** Indexes into DRAFT of the paragraphs that are on screen (a phone hides the second). */
  parts: number[]
  /** The paragraph being typed (an index into parts) and how many of its words show. */
  pi: number
  k: number
  done: boolean
  caret: boolean
}

function Source({ title, kind }: { title: string; kind: string }) {
  return (
    <li>
      <span className="gl"><Globe /></span>
      <span>{title}<small>{kind}</small></span>
    </li>
  )
}

function Published({ children }: { children: ReactNode }) {
  return <li><span className="ok"><Check small={false} /></span>{children}</li>
}

/** One paragraph of the draft. While it streams, the words still to come sit in
 * place, invisible, so the frame never changes height. */
function DraftParagraph({ index, stream, paraRef }: { index: number; stream: Stream | null; paraRef: (el: HTMLParagraphElement | null) => void }) {
  const text = DRAFT[index]
  const at = stream ? stream.parts.indexOf(index) : -1
  let body: ReactNode = text
  if (stream && at !== -1) {
    if (at > stream.pi) {
      body = <span className="ghost">{text}</span>
    } else if (at === stream.pi) {
      const words = text.split(' ')
      const rest = stream.k < words.length ? ' ' + words.slice(stream.k).join(' ') : ''
      body = (
        <>
          {words.slice(0, stream.k).join(' ')}
          {stream.caret ? <span className="caret" /> : null}
          {rest ? <span className="ghost">{rest}</span> : null}
        </>
      )
    }
  }
  return <p className="dr-p" ref={paraRef}>{body}</p>
}

type Step = { title: string; desc: string; frame: (stream: Stream | null, paraRefs: Array<HTMLParagraphElement | null>) => ReactNode }

const STEPS: Step[] = [
  {
    title: 'Ideas find you',
    desc: 'Hot Metal scouts your topics and brings ideas with an angle and sources. Or bring your own.',
    frame: () => (
      <div className="fr">
        <div className="fr-top"><span><b>Field Notes</b> · Ideas</span></div>
        <div className="fr-body">
          <ul className="ideas2">
            <li><b>What I got wrong about pricing my first product</b><small>Angle: a $9 price was fear, not strategy · 3 sources</small></li>
            <li><b>The customer who told me no</b><small>Angle: the feedback that changed the price · 2 sources</small></li>
          </ul>
          <span className="own"><Plus />Or bring your own idea</span>
        </div>
      </div>
    ),
  },
  {
    title: 'Talk it through',
    desc: 'Out loud or in chat. Hot Metal asks who it’s for and what the angle is.',
    frame: () => (
      <div className="fr">
        <div className="fr-top"><span className="mini" aria-hidden="true"><span>Out loud</span><span className="on">In chat</span></span></div>
        <div className="fr-body chatlog">
          <p className="bub them">Who is this for?</p>
          <p className="bub me">First-time founders, about to pick a price.</p>
          <p className="bub them">And the angle?</p>
          <p className="bub me">Cheap isn’t kind. It’s just quiet.</p>
        </div>
      </div>
    ),
  },
  {
    title: 'Research',
    desc: 'Sources gathered before a word is drafted.',
    frame: () => (
      <div className="fr">
        <div className="fr-top"><span><b>Field Notes</b> · Sources</span></div>
        <div className="fr-body">
          <ul className="srcl">
            <Source title="Why founders underprice their first product" kind="Essay" />
            <Source title="Price as a signal of quality" kind="Study" />
            <Source title="Raising prices without losing customers" kind="Guide" />
          </ul>
          <p className="kp">Key points: <i>price signals quality</i> · <i>tell customers first</i></p>
        </div>
      </div>
    ),
  },
  {
    title: 'Draft in your voice',
    desc: 'A first draft that sounds like you wrote it.',
    frame: (stream, paraRefs) => (
      <div className="fr">
        <div className="fr-top"><span><b>Field Notes</b> · Draft</span></div>
        <div className="fr-body">
          <p className="dr-h">What I got wrong about pricing my first product</p>
          {DRAFT.map((_, i) => (
            <DraftParagraph key={i} index={i} stream={stream} paraRef={(el) => { paraRefs[i] = el }} />
          ))}
        </div>
      </div>
    ),
  },
  {
    title: 'Edit together',
    desc: 'Ask for a change, or edit it by hand.',
    frame: () => (
      <div className="fr">
        <div className="fr-top"><span><b>Field Notes</b> · Draft</span></div>
        <div className="fr-body">
          <p className="bub me">Make the ending land harder.</p>
          <p className="ed-p ed-ctx">Nobody had complained about $9. Nobody had been excited about it either.</p>
          <p className="ed-p">So I raised it to $29 and wrote to everyone first. Two people left. <del>Most stayed, and three of them wrote back to say it was about time.</del> <ins>Most stayed. Three wrote back: about time.</ins></p>
        </div>
      </div>
    ),
  },
  {
    title: 'Publish',
    desc: 'To your blog, and to LinkedIn and X.',
    frame: () => (
      <div className="fr">
        <div className="fr-top"><span><b>Field Notes</b> · Published</span></div>
        <div className="fr-body">
          <p className="pb-h">What I got wrong about pricing my first product</p>
          <ul className="pb-rows">
            <Published>Published to your blog</Published>
            <Published>Shared to LinkedIn</Published>
            <Published>Shared to X</Published>
          </ul>
        </div>
      </div>
    ),
  },
]

const ARROWS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }

/**
 * "How Hot Metal helps you write": a step index beside one fixed frame that
 * plays by itself while in view. Picking a step pauses it, and the play/pause
 * button over the frame (shown on hover, always on touch screens) stops or
 * resumes it. Keyboard focus on a step or its frame holds it too. Without JS, or with
 * reduced motion, all six steps sit in a grid, each frame under its caption.
 */
export function HowItWorks() {
  const reducedMotion = useReducedMotion()
  const live = IS_CLIENT && !reducedMotion
  const [cur, setCur] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [keyFocus, setKeyFocus] = useState(false)
  const [stream, setStream] = useState<Stream | null>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const paraRefs = useRef<Array<HTMLParagraphElement | null>>([]).current
  const seen = useInView(innerRef, 0.45)

  const canPlay = live && seen && playing && !keyFocus
  // The draft step waits for its text to finish streaming (or, with nothing to
  // stream, just holds); every other step has a set time.
  const draftDone = cur === DRAFT_STEP && (!stream || stream.done)
  useEffect(() => {
    if (!canPlay) return
    if (cur === DRAFT_STEP && !draftDone) return
    const t = setTimeout(() => setCur((c) => (c + 1) % STEPS.length), cur === DRAFT_STEP ? DRAFT_HOLD_MS : STEP_MS[cur])
    return () => clearTimeout(t)
  }, [canPlay, cur, draftDone])

  // The draft step streams in word by word, from the first word each time it shows.
  useEffect(() => {
    if (!live || cur !== DRAFT_STEP) {
      setStream(null)
      return
    }
    const parts = DRAFT.map((_, i) => i).filter((i) => paraRefs[i]?.offsetParent)
    setStream(parts.length ? { parts, pi: 0, k: 1, done: false, caret: true } : null)
  }, [live, cur, paraRefs])

  useEffect(() => {
    if (!stream || !stream.caret) return
    if (stream.done) {
      const t = setTimeout(() => setStream((s) => (s ? { ...s, caret: false } : s)), CARET_LINGER_MS)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => {
      setStream((s) => {
        if (!s) return s
        const words = DRAFT[s.parts[s.pi]].split(' ').length
        if (s.k < words) return { ...s, k: s.k + 1 }
        if (s.pi + 1 < s.parts.length) return { ...s, pi: s.pi + 1, k: 1 }
        return { ...s, done: true }
      })
    }, WORD_MS)
    return () => clearTimeout(t)
  }, [stream])

  const pick = (i: number, focus = false) => {
    setPlaying(false)
    setCur(i)
    if (focus) tabRefs.current[i]?.focus()
  }

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let to: number | null = null
    if (e.key in ARROWS) to = (i + ARROWS[e.key] + STEPS.length) % STEPS.length
    if (e.key === 'Home') to = 0
    if (e.key === 'End') to = STEPS.length - 1
    if (to === null) return
    e.preventDefault()
    pick(to, true)
  }

  // Keyboard focus on a step or its frame holds playback, so what is being read
  // never changes underneath. The play/pause button is the exception: it is how
  // playback is controlled.
  const holds = (el: Element | null) => Boolean(el && innerRef.current?.contains(el) && !el.closest('.how-play'))
  const onInFocus = (e: FocusEvent<HTMLDivElement>) => {
    setKeyFocus(holds(e.target) && e.target.matches(':focus-visible'))
  }
  const onInBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!holds(e.relatedTarget as Element | null)) setKeyFocus(false)
  }

  return (
    <section className={cx('sec how', live && 'is-live')} id="how" aria-labelledby="how-h">
      <div className="wrap">
        <Rv className="head">
          <h2 id="how-h">How Hot Metal helps you write.</h2>
        </Rv>
        <div className="how-in" ref={innerRef} onFocus={onInFocus} onBlur={onInBlur}>
          <div
            className="tabs"
            id="howTabs"
            aria-label="How Hot Metal helps you write"
            role={live ? 'tablist' : undefined}
            aria-orientation={live ? 'vertical' : undefined}
          >
            {STEPS.map((step, i) => (
              <button
                key={step.title}
                ref={(el) => { tabRefs.current[i] = el }}
                type="button"
                className="tab"
                id={`t${i}`}
                aria-controls={`p${i}`}
                role={live ? 'tab' : undefined}
                aria-selected={live ? i === cur : undefined}
                tabIndex={live ? (i === cur ? 0 : -1) : undefined}
                onClick={() => pick(i)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                <span className="tl">{step.title}</span>
                <span className="td"><span>{step.desc}</span></span>
              </button>
            ))}
          </div>
          <div className="how-panels" id="howPanels">
            {STEPS.map((step, i) => (
              <article
                key={step.title}
                className={cx('hp', live && i === cur && 'on')}
                id={`p${i}`}
                role={live ? 'tabpanel' : undefined}
                tabIndex={live && i === cur ? 0 : undefined}
                aria-labelledby={live ? `t${i}` : `c${i}`}
              >
                <h3 className="hp-cap" id={`c${i}`}>{step.title}<small>{step.desc}</small></h3>
                {step.frame(i === DRAFT_STEP ? stream : null, paraRefs)}
              </article>
            ))}
            {live ? (
              <button
                type="button"
                className="how-play"
                aria-controls="howPanels"
                aria-label={playing ? 'Pause the walkthrough' : 'Play the walkthrough'}
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <Pause /> : <Play />}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
