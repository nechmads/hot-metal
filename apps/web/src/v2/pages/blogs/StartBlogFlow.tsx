import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import {
  checkSlugAvailable,
  createPublication,
  createTopic,
  QuotaExceededError,
  reprovisionPublication,
  updatePublication,
  updateSession,
} from '@/lib/api'
import type { PublicationConfig } from '@/lib/types'
import { userStore$ } from '@/stores/user-store'
import { useStoriesData } from '../../data/useStoriesData'
import { Icon } from '../../icons'
import { asLook, BlogMock, LOOKS, lookName, PLACEHOLDER_TAGLINE, type LookId, type MockContent } from '../../looks/BlogMock'
import { BlogBrowser } from '../../looks/Stage'
import { blogReady, POST_SLUG, slugify } from '../../lib/blog-url'
import { confetti } from '../../lib/confetti'
import { errorText } from '../../lib/errors'
import { destinations, v2Path } from '../../paths'
import { lockScroll, restoreFocus } from '../../shell/scrollLock'
import { useFocusTrap } from '../../shell/useFocusTrap'
import { useV2 } from '../../shell/V2Context'
import { TOPIC_MAX, TOPIC_SUGGEST } from './autopilot'
import { storyTitles } from './blogData'
import { backgroundOf } from './useStartBlog'

const STEPS = ['Name', 'Look', 'Ideas'] as const
/** The server's limits: a blog address is one DNS label. */
const SLUG_MAX = 63
const TAGLINE_MAX = 160
const NAME_MAX = 80
/** Typing pauses this long before the address is checked. */
const CHECK_DELAY_MS = 350
const LEAVE_MS = 280
/** The "Going live" tick shows for a moment before the done screen. */
const LIVE_PAUSE_MS = 700

type Availability = 'checking' | 'available' | 'taken' | 'reserved' | 'invalid' | 'unknown'

/** A blog address from its name: one DNS label. */
const addressFor = (name: string) => slugify(name).slice(0, SLUG_MAX).replace(/-+$/, '')

const shortTitle = (title: string | null | undefined) => {
  const t = title?.trim() || 'your story'
  return t.length > 30 ? `${t.slice(0, 28)}…` : t
}

function SlugStatus({ name, slug, avail }: { name: string; slug: string; avail: Availability | null }) {
  let body: ReactNode = null
  if (name.trim() && !slug) body = <span className="slugmsg bad">Add a letter or digit to the name, or change the address.</span>
  else if (avail === 'available')
    body = (
      <span className="avail">
        <Icon name="check" small /> Available
      </span>
    )
  else if (avail === 'checking') body = <span className="slugmsg">Checking the address…</span>
  else if (avail === 'taken') body = <span className="slugmsg bad">That address is taken. Try another name, or change the address.</span>
  else if (avail === 'reserved') body = <span className="slugmsg bad">That address is reserved. Change it to something else.</span>
  else if (avail === 'invalid') body = <span className="slugmsg bad">Use lowercase letters, digits and single hyphens.</span>
  else if (avail === 'unknown') body = <span className="slugmsg">Couldn’t check the address. It’s checked again when you create the blog.</span>
  return (
    <div className="slugstat" role="status">
      {body}
    </div>
  )
}

function SetupStep({ state, children }: { state: 'ok' | 'on' | 'wait'; children: ReactNode }) {
  return (
    <li className={state === 'wait' ? '' : state}>
      {state === 'ok' ? <Icon name="check" small /> : state === 'on' ? <span className="spin" aria-hidden="true" /> : <span className="dotw" />}
      {children}
    </li>
  )
}

/**
 * Starting a blog: Name → Look → Ideas, then honest setting-up progress (the
 * site is really being made) and the live moment. It opens over the page the
 * writer came from. Closing it while the site is still being set up keeps
 * that going, and a toast says when the blog is live.
 */
const samePath = (a: string, b: string) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '')

export function StartBlogFlow() {
  const { layer, pubs, upsertPub, watchSetup, setScope, toast, noteStoryMoved } = useV2()
  const user = useValue(userStore$.user)
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const bg = backgroundOf(location)
  const storyId = params.get('story')
  const move = params.get('move') === '1'
  const { data } = useStoriesData()

  const [step, setStep] = useState(0)
  const [name, setName] = useState('')
  const [tagline, setTagline] = useState('')
  const [customSlug, setCustomSlug] = useState<string | null>(null)
  const slug = customSlug ?? addressFor(name)
  const [avail, setAvail] = useState<{ slug: string; state: Availability } | null>(null)
  const [look, setLook] = useState<LookId>(() => (params.get('look') ? asLook(params.get('look')) : 'press-machine'))
  const [topics, setTopics] = useState<string[]>([])
  const [ownTopics, setOwnTopics] = useState<string[]>([])
  const [newTopic, setNewTopic] = useState('')
  const [autopilot, setAutopilot] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<PublicationConfig | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [leaving, setLeaving] = useState(false)

  // The new blog as the app knows it now: the setup watcher keeps it current.
  const pub = created ? (pubs?.find((p) => p.id === created.id) ?? created) : null
  const setup = pub ? (blogReady(pub) ? 'ready' : pub.cmsProvisioningStatus === 'failed' ? 'failed' : 'provisioning') : null
  const host = `${slug || 'yourblog'}.hotmetalapp.com`
  const story = storyId ? data?.sessions.find((s) => s.id === storyId) : undefined
  const preview: MockContent = {
    name: name.trim() || user?.name?.trim() || 'Your blog',
    tagline: tagline.trim() || PLACEHOLDER_TAGLINE,
    // The story the writer came from leads: it's the one this blog is for.
    titles: story?.title?.trim()
      ? [story.title.trim(), ...storyTitles(data?.sessions).filter((t) => t !== story.title?.trim())]
      : storyTitles(data?.sessions),
  }

  // Is the address free? Checked once typing pauses; a stale answer is ignored.
  useEffect(() => {
    if (!slug) {
      setAvail(null)
      return
    }
    setAvail({ slug, state: 'checking' })
    let cancelled = false
    const timer = window.setTimeout(() => {
      // Mid-word ("my-") isn't wrong yet, so this also waits for a pause.
      if (!POST_SLUG.test(slug) || slug.length > SLUG_MAX) {
        setAvail({ slug, state: 'invalid' })
        return
      }
      checkSlugAvailable(slug).then(
        (r) => !cancelled && setAvail({ slug, state: r.available ? 'available' : (r.reason ?? 'taken') }),
        () => !cancelled && setAvail({ slug, state: 'unknown' }),
      )
    }, CHECK_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [slug])
  const slugState = avail?.slug === slug ? avail.state : null
  const canNext = !!name.trim() && !!slug && (slugState === 'available' || slugState === 'unknown')

  useEffect(() => {
    if (step !== 3 || setup !== 'ready') return
    const timer = window.setTimeout(() => setStep(4), LIVE_PAUSE_MS)
    return () => window.clearTimeout(timer)
  }, [step, setup])

  // However the flow ends (a button, Escape, the browser's Back), a blog
  // still being set up keeps being watched and announces itself when live,
  // and a first blog becomes the scope. Setting the scope waits until the
  // flow is gone: the page behind may follow the scope to another URL.
  const ending = useRef({ created: null as PublicationConfig | null, setup: null as string | null, first: false })
  ending.current.created = created
  ending.current.setup = setup
  // Set once the flow is gone, for a blog whose creation was still under way.
  const gone = useRef(false)
  useEffect(() => {
    // Mounting again (React's dev double-mount) means the flow is back.
    gone.current = false
    return () => {
      gone.current = true
      const { created: c, setup: s, first } = ending.current
      if (!c) return
      if (s === 'provisioning') watchSetup(c.id, true)
      if (first) setScope(c.id)
    }
  }, [watchSetup, setScope])

  const released = useRef(false)
  const leaveTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])
  /** Animates out, then goes to `to`, or back to the page behind the flow. */
  const leave = useCallback(
    (to?: string) => {
      if (released.current) return
      released.current = true
      setLeaving(true)
      const go = () => {
        // Going to the page behind is going back: it is still mounted there.
        // (react-router numbers its history entries; 0 means nothing to go back to.)
        const canGoBack = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0
        if (bg && canGoBack && (!to || samePath(to, bg.pathname))) navigate(-1)
        else navigate(to ?? (bg ? `${bg.pathname}${bg.search}` : destinations.blogs()), { replace: true })
      }
      leaveTimer.current = window.setTimeout(go, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : LEAVE_MS)
    },
    [bg, navigate],
  )
  const close = () => {
    if (creating) return
    if (step === 3 && setup === 'provisioning') toast('Still setting up. We’ll tell you when it’s live.')
    leave()
  }

  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box, { enabled: !!layer, released, onEscape: close })
  // Hold the page still behind the flow, and give focus back on the way out.
  // The opener is read on the first render, before the flow takes focus
  // (effects can run twice in development).
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => {
    if (!layer) return
    const unlock = lockScroll()
    return () => {
      unlock()
      restoreFocus(opener)
    }
  }, [layer, opener])
  // Each step starts at its first field, or its heading for a screen reader.
  const heading = useRef<HTMLHeadingElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!layer) return
    ;(step === 0 ? nameInput.current : heading.current)?.focus({ preventScroll: true })
  }, [step, layer])
  const check = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (step === 4) confetti(check.current, layer)
  }, [step, layer])

  const toggleTopic = (topic: string) =>
    setTopics((ts) => (ts.includes(topic) ? ts.filter((t) => t !== topic) : [...ts, topic]))
  const addTopic = () => {
    const topic = newTopic.trim().slice(0, TOPIC_MAX)
    setNewTopic('')
    if (!topic) return
    const known = [...TOPIC_SUGGEST, ...ownTopics].find((t) => t.toLowerCase() === topic.toLowerCase())
    if (!known) setOwnTopics((ts) => [...ts, topic])
    setTopics((ts) => (ts.includes(known ?? topic) ? ts : [...ts, known ?? topic]))
  }

  const create = async () => {
    if (creating) return
    const first = !pubs?.length
    setCreating(true)
    setError(null)
    setStep(3)
    let made: PublicationConfig
    try {
      made = await createPublication({
        name: name.trim(),
        slug,
        tagline: tagline.trim() || undefined,
        templateId: look,
        defaultAuthor: user?.name?.trim() || undefined,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        autoPublishMode: 'ideas-only',
        scoutSchedule: { type: 'daily', hour: 8 },
      })
    } catch (err) {
      setCreating(false)
      setStep(2)
      setError(
        err instanceof QuotaExceededError
          ? `${err.message}. Write to ${err.upgradeEmail} to get more.`
          : errorText(err, 'Couldn’t create your blog. Try again.'),
      )
      return
    }
    AnalyticsManager.track(AnalyticsEvent.PublicationCreated, { publicationId: made.id, name: made.name, source: 'dashboard-v2' })
    ending.current.first = first
    upsertPub(made)
    if (gone.current) {
      // The writer left (the browser's Back) while it was being made.
      if (first) setScope(made.id)
      if (blogReady(made)) toast(`${made.name} is live`)
      else {
        watchSetup(made.id, true)
        toast(`${made.name} is being set up. We’ll tell you when it’s live.`)
      }
    } else {
      setCreated(made)
      setCreating(false)
      if (!blogReady(made)) watchSetup(made.id)
    }

    // The blog exists now; the rest is best effort and can be fixed later.
    const [moved, ...rest] = await Promise.allSettled([
      storyId && move ? updateSession(storyId, { publicationId: made.id }) : Promise.resolve(null),
      ...(autopilot ? [] : [updatePublication(made.id, { scoutEnabled: false }).then(upsertPub)]),
      ...topics.map((t) => createTopic(made.id, { name: t })),
    ])
    if (moved.status === 'fulfilled' && storyId && move) noteStoryMoved(storyId, made.id)
    // The topics' saves are the last ones in `rest`.
    for (const r of rest.slice(rest.length - topics.length))
      if (r.status === 'fulfilled') AnalyticsManager.track(AnalyticsEvent.TopicCreated, { publicationId: made.id, source: 'start-blog' })
    if (moved.status === 'rejected') toast('Couldn’t move your story to the new blog. Move it from the story.', 'error')
    else if (rest.some((r) => r.status === 'rejected'))
      toast('Some of your Autopilot choices didn’t save. Check them on the blog’s page.', 'error')
  }

  const retry = async () => {
    if (!pub) return
    setRetrying(true)
    try {
      await reprovisionPublication(pub.id)
      upsertPub({ ...pub, cmsProvisioningStatus: 'provisioning' })
      watchSetup(pub.id)
    } catch (err) {
      toast(errorText(err, 'Couldn’t start setting it up again. Try again in a moment.'), 'error')
    } finally {
      setRetrying(false)
    }
  }

  if (!layer) return null

  const back = (to: number) => (
    <button type="button" className="vbtn ghost" onClick={() => setStep(to)}>
      <Icon name="left" small /> Back
    </button>
  )
  const title = (text: ReactNode) => (
    <h2 ref={heading} tabIndex={-1}>
      {text}
    </h2>
  )

  let panel: ReactNode
  if (step === 0) {
    panel = (
      <form
        className="fin"
        key={0}
        onSubmit={(e) => {
          e.preventDefault()
          if (canNext) setStep(1)
        }}
      >
        {title('Name your blog')}
        <p className="muted">You can change any of this later.</p>
        <label className="flabel" htmlFor="v2-fname">
          Name
        </label>
        <div className="field">
          <input
            id="v2-fname"
            ref={nameInput}
            value={name}
            maxLength={NAME_MAX}
            placeholder="e.g. Field Notes"
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <label className="flabel" htmlFor="v2-ftag">
          One line about it <span className="faint">· optional</span>
        </label>
        <div className="field">
          <input
            id="v2-ftag"
            value={tagline}
            maxLength={TAGLINE_MAX}
            placeholder="What you write about, in a sentence"
            autoComplete="off"
            onChange={(e) => setTagline(e.target.value)}
          />
        </div>
        {customSlug === null ? (
          <div className="slugline">
            <Icon name="globe" small />
            <span>
              <b>{slug || 'yourblog'}</b>.hotmetalapp.com
            </span>
            <button type="button" className="linkbtn" onClick={() => setCustomSlug(slug)}>
              Change
            </button>
          </div>
        ) : (
          <>
            <label className="flabel" htmlFor="v2-fslug">
              Address
            </label>
            <div className="field">
              <input
                id="v2-fslug"
                value={customSlug}
                maxLength={SLUG_MAX}
                autoComplete="off"
                spellCheck={false}
                autoFocus
                onChange={(e) =>
                  setCustomSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]+/g, '-')
                      .replace(/-{2,}/g, '-')
                      .replace(/^-/, ''),
                  )
                }
              />
              <span className="sfx">.hotmetalapp.com</span>
            </div>
          </>
        )}
        <SlugStatus name={name} slug={slug} avail={slugState} />
        <div className="fnav">
          <span />
          <button type="submit" className="vbtn solid" disabled={!canNext}>
            Next <Icon name="arrow" small className="arr" />
          </button>
        </div>
      </form>
    )
  } else if (step === 1) {
    panel = (
      <div className="fin" key={1}>
        {title('Pick a look')}
        <p className="muted">Eight designs. Switch any time.</p>
        <div className="flooks">
          {LOOKS.map((l) => (
            <button key={l.id} type="button" className="look" aria-pressed={look === l.id} onClick={() => setLook(l.id)}>
              <span className="th">
                <BlogMock look={l.id} content={preview} />
                {look === l.id && (
                  <span className="chk">
                    <Icon name="check" small />
                  </span>
                )}
              </span>
              <span className="nm">{l.name}</span>
            </button>
          ))}
        </div>
        <div className="fnav">
          {back(0)}
          <button type="button" className="vbtn solid" onClick={() => setStep(2)}>
            Next <Icon name="arrow" small className="arr" />
          </button>
        </div>
      </div>
    )
  } else if (step === 2) {
    panel = (
      <div className="fin" key={2}>
        {title('What will you write about?')}
        <p className="muted">Autopilot uses these to find ideas for you.</p>
        <div className="ftopics" role="group" aria-label="Topics">
          {[...TOPIC_SUGGEST, ...ownTopics].map((t) => (
            <button key={t} type="button" aria-pressed={topics.includes(t)} onClick={() => toggleTopic(t)}>
              {t}
            </button>
          ))}
        </div>
        <label className="sr" htmlFor="v2-ftopic">
          Add a topic
        </label>
        <input
          className="finput"
          id="v2-ftopic"
          value={newTopic}
          maxLength={TOPIC_MAX}
          placeholder="Add your own and press Enter"
          autoComplete="off"
          onChange={(e) => setNewTopic(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            addTopic()
          }}
        />
        <div className="aprow">
          <span className="grow">
            <b id="v2-fap">Find me ideas every morning</b>
            <small>Suggestions only. Nothing goes out without you.</small>
          </span>
          <button
            type="button"
            className="switch"
            role="switch"
            aria-checked={autopilot}
            aria-labelledby="v2-fap"
            onClick={() => setAutopilot((a) => !a)}
          />
        </div>
        {error && (
          <p className="pnote bad" role="alert">
            {error}
          </p>
        )}
        <div className="fnav">
          {back(1)}
          <button type="button" className="vbtn amber" onClick={() => void create()}>
            Create my blog
          </button>
        </div>
      </div>
    )
  } else if (step === 3) {
    const pct = !created ? 15 : setup === 'ready' ? 100 : 60
    panel = (
      <div className="fin" key={3}>
        {title(`Setting up ${name.trim()}`)}
        <p className="muted">Usually about a minute. You can close this and keep writing. We’ll tell you when it’s live.</p>
        <div className="progress" aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </div>
        <ul className="lsteps">
          <SetupStep state={created ? 'ok' : 'on'}>Reserving {host}</SetupStep>
          <SetupStep state={!created || setup === 'failed' ? 'wait' : setup === 'ready' ? 'ok' : 'on'}>
            Dressing it in {lookName(look)}
          </SetupStep>
          <SetupStep state={setup === 'ready' ? 'ok' : 'wait'}>Going live</SetupStep>
        </ul>
        {setup === 'failed' && (
          <p className="pnote bad" role="alert">
            Setting up the site didn’t finish.{' '}
            <button type="button" className="vbtn ghost sm" disabled={retrying} onClick={() => void retry()}>
              {retrying ? 'Starting…' : 'Try again'}
            </button>
          </p>
        )}
      </div>
    )
  } else {
    panel = (
      <div className="fin" key={4}>
        <div className="fdone">
          <div className="bigcheck" ref={check}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7" />
            </svg>
          </div>
          {title(`${name.trim()} is live`)}
          <span className="addr solo">
            <Icon name="globe" small />
            {host}
          </span>
          <div className="stack">
            {storyId ? (
              <button
                type="button"
                className="vbtn amber lg"
                onClick={() => leave(destinations.story(storyId))}
              >
                Back to “{shortTitle(story?.title)}”
              </button>
            ) : (
              <button type="button" className="vbtn amber lg" onClick={() => leave(v2Path())}>
                {data?.sessions.length ? 'Write a story' : 'Write your first story'}
              </button>
            )}
            <button type="button" className="vbtn ghost" onClick={() => leave(destinations.blog(pub!.id))}>
              See my blog
            </button>
          </div>
        </div>
      </div>
    )
  }

  const done = step >= 3
  return createPortal(
    <div
      ref={box}
      className={`flow${leaving ? ' out' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Start a blog"
      tabIndex={-1}
    >
      <header className="fh">
        <button type="button" className="ib" aria-label="Close" disabled={creating} onClick={close}>
          <Icon name="x" />
        </button>
        <div className="fsteps" aria-hidden="true">
          {STEPS.map((t, i) => (
            <Fragment key={t}>
              {i > 0 && <em />}
              <span className={step > i || done ? 'past' : step === i ? 'on' : ''}>
                <i>{step > i || done ? '✓' : i + 1}</i>
                <b>{t}</b>
              </span>
            </Fragment>
          ))}
        </div>
        <span className="fh-end" />
      </header>
      <div className="fbody">
        <section className="fpanel" aria-label={done ? 'Your new blog' : `Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
          {panel}
        </section>
        <section className="fprev" aria-hidden="true">
          <BlogBrowser host={host} look={look} content={preview} />
          <p className="fcap">
            <i /> Live preview
          </p>
        </section>
      </div>
    </div>,
    layer,
  )
}
