/**
 * The home page's "moments": each one wakes up (animations, loops) while it is
 * in view, and rests when it scrolls away.
 */
import { useEffect, useRef, useState, type FocusEvent, type RefObject } from 'react'
import { Link } from 'react-router'
import { Rv } from '../Rv'
import { cx, useInView, useReducedMotion, useReveal } from '../hooks'
import { ArrowRight, Check } from '../icons'
import { LOOKS } from './looks'

/** A moment's wrapper state: revealed once, and "on" whenever at least 30% is in view. */
function useScene(ref: RefObject<HTMLDivElement | null>) {
  const shown = useReveal(ref)
  const on = useInView(ref, 0.3)
  return { on, className: cx('rv', shown && 'in', on && 'on') }
}

const WAVE_BARS = 36
const TALK_START_SECS = 3 * 60 + 41
const PHASE_MS = 7000

function clock(secs: number): string {
  return `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
}

/** Talk: the one dark card. A ticking timer, and the call moving from before a draft to after one. */
export function TalkSection() {
  const reducedMotion = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const { on, className } = useScene(ref)
  const [secs, setSecs] = useState(TALK_START_SECS)
  const [afterDraft, setAfterDraft] = useState(false)

  useEffect(() => {
    if (!on) return
    const t = setInterval(() => setSecs((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [on])

  useEffect(() => {
    setAfterDraft(false)
    if (!on || reducedMotion) return
    const t = setInterval(() => setAfterDraft((b) => !b), PHASE_MS)
    return () => clearInterval(t)
  }, [on, reducedMotion])

  return (
    <section className="sec" id="talk" aria-labelledby="talk-h">
      <div className="wrap split">
        <Rv className="txt">
          <h2 id="talk-h">Talk it over, like with an editor.</h2>
          <p className="ans">Just talk. Share the idea, answer Hot Metal’s questions and ask for changes in a natural voice conversation, before the first draft and after it.</p>
        </Rv>
        <div ref={ref} className={cx('scene sc-talk', className)}>
          <div className={cx('surf call', afterDraft && 'pb')} id="call">
            <div className="call-top"><span className="live"><i />Talk · live</span><span className="timer" id="timer">{clock(secs)}</span></div>
            <div className="wave" aria-hidden="true">
              {Array.from({ length: WAVE_BARS }, (_, i) => <b key={i} />)}
            </div>
            <div className="caps a">
              <p className="cap"><span className="sr">Hot Metal: </span>What do you wish you'd known before launch?</p>
              <p className="cap you"><span className="sr">You: </span>That nobody reads the pricing page the way I do.</p>
              <p className="cap"><span className="sr">Hot Metal: </span>Is that the angle, or the opening line?</p>
            </div>
            <div className="caps b" aria-hidden="true">
              <p className="cap"><span className="sr">Hot Metal: </span>I tightened the opening. Want to hear it?</p>
              <p className="cap you"><span className="sr">You: </span>Yes. And cut the part about the spreadsheet.</p>
              <p className="cap"><span className="sr">Hot Metal: </span>Cut. Reading it back now.</p>
            </div>
            <div className="phase" aria-hidden="true"><span>Before the draft</span><span>After a draft</span></div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Voice: the generic sentence struck through, then the writer's own. */
export function VoiceSection() {
  const ref = useRef<HTMLDivElement>(null)
  const { className } = useScene(ref)
  return (
    <section className="sec" id="voice" aria-labelledby="voice-h">
      <div className="wrap">
        <Rv className="head">
          <h2 id="voice-h">Your ideas, your voice.</h2>
          <p className="ans">Hot Metal learns your voice from what you’ve already published, and keeps learning from every edit and conversation.</p>
        </Rv>
        <div ref={ref} className={cx('scene sc-voice vs', className)}>
          <p className="vs-gen"><del className="cl">In today’s fast-paced digital landscape, choosing the right price is crucial to your product’s long-term success.</del></p>
          <span className="vs-to" aria-hidden="true" />
          <p className="vs-you">I priced my first product at $9 because I was scared of the word no.</p>
        </div>
      </div>
    </section>
  )
}

const LOOK_MS = 3200
const FIRST_LOOK = 3

/**
 * Blog looks: one readable slice at a time. The names pick one, and while the
 * moment is in view it slowly cycles on its own, unless the visitor is pointing
 * at it or has picked one.
 */
export function BlogLooks() {
  const reducedMotion = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const namesRef = useRef<HTMLUListElement>(null)
  const { on, className } = useScene(ref)
  const [look, setLook] = useState(FIRST_LOOK)
  const lookRef = useRef(FIRST_LOOK)
  const userLook = useRef(false)

  const showLook = (k: number) => {
    lookRef.current = k
    setLook(k)
    // On narrow screens the names strip scrolls: keep the chosen name centred.
    const bar = namesRef.current
    const button = bar?.querySelector<HTMLElement>(`[data-k="${k}"]`)
    if (!bar || !button || bar.scrollWidth <= bar.clientWidth + 2) return
    const br = button.getBoundingClientRect()
    const nr = bar.getBoundingClientRect()
    bar.scrollTo({ left: bar.scrollLeft + br.left - nr.left - nr.width / 2 + br.width / 2, behavior: reducedMotion ? 'auto' : 'smooth' })
  }

  // A strip that scrolls starts at its first look ("Starter").
  useEffect(() => {
    const bar = namesRef.current
    if (bar && bar.scrollWidth > bar.clientWidth + 2) {
      lookRef.current = 0
      setLook(0)
      bar.scrollLeft = 0
    }
  }, [])

  useEffect(() => {
    if (!on || reducedMotion) return
    const t = setInterval(() => {
      if (!userLook.current) showLook((lookRef.current + 1) % LOOKS.length)
    }, LOOK_MS)
    return () => clearInterval(t)
    // showLook reads only refs and a stable setter, so it need not be a dependency.
  }, [on, reducedMotion])

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!ref.current?.contains(e.relatedTarget as Node | null)) userLook.current = false
  }

  return (
    <section className="sec" id="blog" aria-labelledby="blog-h">
      <div className="wrap">
        <Rv className="head">
          <h2 id="blog-h">Choose the look and feel of your blog.</h2>
          <p className="ans">Beautiful templates to choose from, all running on EmDash, the modern blogging platform. Your own domain, RSS and comments included.</p>
        </Rv>
        <div
          ref={ref}
          className={cx('scene sc-looks peek', className)}
          onMouseEnter={() => { userLook.current = true }}
          onMouseLeave={() => { userLook.current = false }}
          onFocus={() => { userLook.current = true }}
          onBlur={onBlur}
        >
          <ul className="view" id="fan" aria-label="The eight blog looks">
            {LOOKS.map((l, k) => (
              <li key={l.name} className={cx('lk', k === look && 'on')} data-k={k}>
                <span className="sr">{l.name}</span>
                {l.slice}
              </li>
            ))}
          </ul>
          <ul className="names" id="names" aria-label="Choose a look" ref={namesRef}>
            {LOOKS.map((l, k) => (
              <li key={l.name}>
                <button
                  type="button"
                  data-k={k}
                  aria-pressed={k === look}
                  onClick={() => { userLook.current = true; showLook(k) }}
                  onFocus={() => showLook(k)}
                  onMouseEnter={() => showLook(k)}
                >
                  {l.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/** The three ways in, as the /ai-agents page and .well-known/llms.txt describe them. */
const AGENT_WAYS = [
  { name: 'MCP connector', who: 'Claude and any MCP assistant' },
  { name: 'Agents API', who: 'Your own agents and workflows' },
  { name: 'Agent skill', who: 'Assistants that read skills' },
]

/**
 * Agents ready: an assistant starting a story in Hot Metal (a request, the
 * Hot Metal tool call, the reply), and the three ways any agent connects.
 */
export function AgentsReady() {
  const ref = useRef<HTMLDivElement>(null)
  const { className } = useScene(ref)
  return (
    <section className="sec" id="agents" aria-labelledby="agents-h">
      <div className="wrap split flip">
        <Rv className="txt">
          <h2 id="agents-h">Agents ready.</h2>
          <p className="ans">Hot Metal is AI native, so any agent can connect to it easily. Add Claude or any MCP assistant in a minute and choose what it may touch, or plug your own agents into the API. They start stories, draft and publish for you.</p>
          <p className="more"><Link className="link" to="/ai-agents">Hot Metal for agents <ArrowRight /></Link></p>
        </Rv>
        <div ref={ref} className={cx('scene sc-agents surf ag', className)}>
          <div className="ag-chat">
            <p className="bub me"><span className="sr">You: </span>Start a story in Hot Metal about pricing my first product.</p>
            <p className="ag-tool"><span className="ok"><Check small={false} /></span>Hot Metal · draft started in Field Notes</p>
            <p className="bub them"><span className="sr">Assistant: </span>Your draft is ready. Want me to publish it?</p>
          </div>
          <ul className="ag-ways" aria-label="Ways to connect">
            {AGENT_WAYS.map((w) => (
              <li key={w.name}><b>{w.name}</b><span>{w.who}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
