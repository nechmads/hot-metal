import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { getTierLimits } from '@hotmetal/shared'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { createTopic, deleteTopic, fetchTopics, QuotaExceededError, triggerScout, updateTopic } from '@/lib/api'
import type { PublicationConfig, Topic } from '@/lib/types'
import { userStore$ } from '@/stores/user-store'
import { useStoriesData } from '../../data/useStoriesData'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { stagger } from '../../lib/stagger'
import { relativeTime, upcomingAt } from '../../lib/time'
import { destinations } from '../../paths'
import { Popover } from '../../shell/Popover'
import { ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { useV2 } from '../../shell/V2Context'
import {
  autopilotReport,
  type AutopilotChanges,
  cadenceLabel,
  cadenceMax,
  FREQUENCIES,
  frequencyOf,
  hourLabel,
  hourOf,
  lately,
  MODES,
  modeOf,
  TOPIC_MAX,
  TOPIC_SUGGEST,
  topicsLabel,
  withFrequency,
  withHour,
} from './autopilot'
import { usePubSave } from './usePubSave'
import { useBlogScope } from './useBlogScope'

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

interface Option<T> {
  value: T
  label: string
  /** Why it can't be picked (the plan doesn't include it). */
  locked?: string
}

/** One tappable part of the sentence: a word that opens a short list of choices. */
function Choice<T extends string | number>({
  name,
  value,
  label,
  options,
  onPick,
}: {
  name: string
  value: T
  label: string
  options: readonly Option<T>[]
  onPick: (value: T) => void
}) {
  const [open, setOpen] = useState(false)
  // The word flashes once when it changes.
  const [flash, setFlash] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`tok${flash ? ' flash' : ''}`}
        onAnimationEnd={() => setFlash(false)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${name}: ${label}`}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label={name} className="tokpop">
          {options.map((o) => (
            <button
              key={String(o.value)}
              type="button"
              role="menuitemradio"
              aria-checked={o.value === value}
              aria-disabled={o.locked ? true : undefined}
              onClick={() => {
                if (o.locked) return
                setOpen(false)
                anchor.current?.focus()
                if (o.value === value) return
                onPick(o.value)
                setFlash(true)
              }}
            >
              <span className="grow">
                {o.label}
                {o.locked && <small>{o.locked}</small>}
              </span>
              {o.value === value && (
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

/** The topics part: the blog's topics to switch on and off, suggestions, and a field to add one. */
function TopicsChoice({
  pub,
  topics,
  setTopics,
}: {
  pub: PublicationConfig
  topics: Topic[]
  setTopics: (update: (topics: Topic[]) => Topic[]) => void
}) {
  const { toast } = useV2()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const anchor = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setOpen(false), [])
  const suggestions = TOPIC_SUGGEST.filter((s) => !topics.some((t) => t.name.toLowerCase() === s.toLowerCase()))

  // Saving one topic at a time. Controls stay enabled (disabling the one
  // with focus would drop it), and a second action waits for the first.
  const toggle = async (topic: Topic) => {
    if (busy) return
    setBusy(topic.id)
    setTopics((ts) => ts.map((t) => (t.id === topic.id ? { ...t, isActive: !topic.isActive } : t)))
    try {
      const saved = await updateTopic(topic.id, { isActive: !topic.isActive })
      setTopics((ts) => ts.map((t) => (t.id === saved.id ? saved : t)))
      AnalyticsManager.track(AnalyticsEvent.TopicToggled, { publicationId: pub.id, active: saved.isActive })
    } catch (err) {
      setTopics((ts) => ts.map((t) => (t.id === topic.id ? topic : t)))
      toast(errorText(err, 'Couldn’t change that topic. Try again.'), 'error')
    } finally {
      setBusy(null)
    }
  }

  // Removing takes the topic off the blog for good; the ideas it found stay.
  const remove = async (topic: Topic, chip: HTMLElement | null) => {
    if (busy) return
    setBusy(topic.id)
    // Focus moves to a neighbouring chip, or the field, as this one goes.
    const sibling = chip?.nextElementSibling ?? chip?.previousElementSibling
    const next = sibling instanceof HTMLButtonElement ? sibling : sibling?.querySelector<HTMLElement>('button')
    try {
      await deleteTopic(topic.id)
      setTopics((ts) => ts.filter((t) => t.id !== topic.id))
      AnalyticsManager.track(AnalyticsEvent.TopicDeleted, { publicationId: pub.id })
      toast(`Removed “${topic.name}”.`)
      window.requestAnimationFrame(() => (next?.isConnected ? next : document.querySelector<HTMLElement>('.v2 .pop.topics input'))?.focus())
    } catch (err) {
      toast(errorText(err, 'Couldn’t remove that topic. Try again.'), 'error')
    } finally {
      setBusy(null)
    }
  }

  const add = async (raw: string) => {
    const name = raw.trim().slice(0, TOPIC_MAX)
    if (!name || busy) return
    const known = topics.find((t) => t.name.toLowerCase() === name.toLowerCase())
    if (known) {
      if (!known.isActive) await toggle(known)
      return
    }
    setBusy(name)
    try {
      const made = await createTopic(pub.id, { name })
      setTopics((ts) => [...ts, made])
      AnalyticsManager.track(AnalyticsEvent.TopicCreated, { publicationId: pub.id, source: 'autopilot' })
      // A suggestion that was clicked turns into the new topic's chip: focus follows it.
      window.requestAnimationFrame(() => {
        if (document.activeElement === document.body)
          document.querySelector<HTMLElement>(`[data-topic="${made.id}"]`)?.focus({ preventScroll: true })
      })
    } catch (err) {
      toast(
        err instanceof QuotaExceededError
          ? `${err.message}. Write to ${err.upgradeEmail} to get more.`
          : errorText(err, 'Couldn’t add that topic. Try again.'),
        'error',
      )
    } finally {
      setBusy(null)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const name = draft
    setDraft('')
    void add(name)
  }

  const label = topicsLabel(topics)
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="tok"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Topics: ${label}`}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="Topics" kind="dialog" className="topics">
          <div className="tg">
            {topics.map((t) => (
              <span key={t.id} className="chip" aria-busy={busy === t.id || undefined}>
                <button type="button" data-topic={t.id} aria-pressed={t.isActive} onClick={() => void toggle(t)}>
                  {t.name}
                </button>
                <button
                  type="button"
                  className="rm"
                  aria-label={`Remove ${t.name}`}
                  title="Remove topic"
                  onClick={(e) => void remove(t, e.currentTarget.parentElement)}
                >
                  <Icon name="x" small />
                </button>
              </span>
            ))}
            {suggestions.map((s) => (
              <button key={s} type="button" aria-pressed={false} aria-busy={busy === s || undefined} onClick={() => void add(s)}>
                <Icon name="plus" small /> {s}
              </button>
            ))}
          </div>
          <form onSubmit={submit}>
            <input
              value={draft}
              maxLength={TOPIC_MAX}
              placeholder="Add a topic and press Enter"
              aria-label="Add a topic"
              onChange={(e) => setDraft(e.target.value)}
            />
          </form>
        </Popover>
      )}
    </>
  )
}

/** What "Look now" sets off, by mode (a manual look runs the whole Autopilot, writing included). */
const LOOKING: Record<PublicationConfig['autoPublishMode'], string> = {
  'ideas-only': 'Looking for ideas now. They show up here in a few minutes.',
  draft: 'Looking now. It writes a draft from the best idea for your review.',
  'full-auto': 'Looking now. It writes a story from the best idea and publishes it.',
}

function Lately({ pub, noTopics }: { pub: PublicationConfig; noTopics: boolean }) {
  const { data } = useStoriesData()
  const { toast } = useV2()
  // `confirm`: in full-auto a look publishes, so the first tap asks.
  const [looking, setLooking] = useState<'idle' | 'confirm' | 'asking' | 'asked'>('idle')
  const items = data ? lately(pub.id, data.sessions, data.ideas) : null
  // The server skips a look while Autopilot is off or has no topics.
  const blocked = !pub.scoutEnabled ? 'Turn Autopilot on first.' : noTopics ? 'Pick a topic first.' : null
  const busy = looking === 'asking' || looking === 'asked'
  // The question only stands while a look would still publish; it is asked
  // again after Autopilot, its topics or its mode change.
  const confirming = looking === 'confirm' && !blocked && pub.autoPublishMode === 'full-auto'
  useEffect(() => setLooking((l) => (l === 'confirm' ? 'idle' : l)), [blocked, pub.autoPublishMode])

  useEffect(() => {
    if (looking !== 'asked') return
    const t = window.setTimeout(() => setLooking('idle'), 60_000)
    return () => window.clearTimeout(t)
  }, [looking])

  const lookNow = async () => {
    if (blocked || busy) return
    if (pub.autoPublishMode === 'full-auto' && !confirming) {
      setLooking('confirm')
      return
    }
    setLooking('asking')
    try {
      await triggerScout(pub.id)
      AnalyticsManager.track(AnalyticsEvent.ScoutTriggered, { publicationId: pub.id, source: 'autopilot' })
      setLooking('asked')
      toast(LOOKING[pub.autoPublishMode] ?? LOOKING['ideas-only'])
    } catch (err) {
      setLooking('idle')
      toast(errorText(err, 'Couldn’t start looking. Try again in a moment.'), 'error')
    }
  }

  return (
    <>
      <div className="sec st" style={stagger(2)}>
        <h2>Lately</h2>
        {blocked && <span className="lookwhy">{blocked}</span>}
        <button
          type="button"
          aria-disabled={blocked || busy ? true : undefined}
          aria-busy={looking === 'asking' || undefined}
          title={blocked ?? undefined}
          onBlur={() => looking === 'confirm' && setLooking('idle')}
          onClick={() => void lookNow()}
        >
          <Icon name="spark" small />{' '}
          {confirming ? 'Look and publish now?' : busy ? 'Looking…' : 'Look now'}
        </button>
      </div>
      <div className="st" style={stagger(3)}>
        {items === null ? null : items.length === 0 ? (
          <div className="empty-line">
            {pub.scoutEnabled
              ? 'Nothing yet. What Autopilot finds shows up here.'
              : 'Nothing yet. Turn it on and what it finds shows up here.'}
          </div>
        ) : (
          <ul className="tline">
            {items.map((item) =>
              item.kind === 'draft' ? (
                <li key={`d-${item.session.id}`}>
                  <span className="ti">
                    <Icon name="pen" small />
                  </span>
                  <span className="tx">
                    <b>Drafted “{item.session.title?.trim() || 'Untitled'}”</b>
                    <small>{relativeTime(item.at)} · waiting for you</small>
                  </span>
                  <Link className="vbtn line sm" to={destinations.story(item.session.id)}>
                    Review
                  </Link>
                </li>
              ) : (
                <li key={`i-${item.at}`}>
                  <span className="ti">
                    <Icon name="spark" small />
                  </span>
                  <span className="tx">
                    <b>
                      Found {item.count} idea{item.count === 1 ? '' : 's'}
                    </b>
                    <small>{relativeTime(item.at)}</small>
                  </span>
                  <Link className="vbtn ghost sm" to={destinations.stories('idea')}>
                    See ideas
                  </Link>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </>
  )
}

/**
 * Autopilot for one blog: one sentence with tappable parts (how often, when,
 * which topics, and what to do with what it finds), an on/off switch, a line
 * on what reaches the blog without review, and what it found lately.
 */
export function AutopilotPage() {
  const { id = '' } = useParams()
  // One blog's state (topics, saves in flight) never shows on another's page.
  return <AutopilotFor key={id} id={id} />
}

function AutopilotFor({ id }: { id: string }) {
  const { pubs, pubsError, reloadPubs } = useV2()
  const pub = pubs?.find((p) => p.id === id) ?? null
  useBlogScope(pub, destinations.autopilot)
  const user = useValue(userStore$.user)
  const limits = getTierLimits(user?.tier ?? 'creator')

  const [topics, setTopicsState] = useState<Topic[] | null>(null)
  const [topicsError, setTopicsError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setTopicsState(null)
    setTopicsError(false)
    if (!id) return
    let cancelled = false
    fetchTopics(id).then(
      (ts) => {
        if (cancelled) return
        setTopicsState(ts)
        // After "try again", focus moves to the topics that replaced it.
        if (attempt > 0)
          window.requestAnimationFrame(() => {
            if (document.activeElement === document.body)
              document.querySelector<HTMLElement>('.sentence [aria-haspopup="dialog"]')?.focus({ preventScroll: true })
          })
      },
      () => !cancelled && setTopicsError(true),
    )
    return () => {
      cancelled = true
    }
  }, [id, attempt])
  const setTopics = useCallback((update: (ts: Topic[]) => Topic[]) => setTopicsState((ts) => (ts ? update(ts) : ts)), [])

  const { save: saveChanges } = usePubSave(pub)
  const save = (changes: AutopilotChanges, success?: string) => {
    if (!pub) return
    const { toggled, schedule } = autopilotReport({ ...pub, ...changes }, changes)
    void saveChanges(changes, success).then((ok) => {
      if (!ok) return
      if (toggled !== null) AnalyticsManager.track(AnalyticsEvent.ScoutAutomationToggled, { publicationId: pub.id, enabled: toggled })
      if (schedule) AnalyticsManager.track(AnalyticsEvent.ScoutScheduleUpdated, { publicationId: pub.id, ...schedule })
    })
  }

  if (!pub) {
    return (
      <>
        <div className="top">
          <ScopeSwitcher />
        </div>
        <div className="page enter">
          {pubsError ? (
            <div className="error-line">
              Couldn’t load your blogs.{' '}
              <button type="button" className="vbtn ghost sm" onClick={reloadPubs}>
                Try again
              </button>
            </div>
          ) : pubs === null ? null : (
            <div className="error-line">
              This blog isn’t in your account. <Link to={destinations.blogs()}>See your blogs</Link>
            </div>
          )}
        </div>
      </>
    )
  }

  const on = pub.scoutEnabled
  const schedule = pub.scoutSchedule ?? { type: 'daily' as const, hour: 8 }
  const frequency = frequencyOf(schedule)
  const hour = hourOf(schedule)
  const mode = modeOf(pub.autoPublishMode)
  const maxPerWeek = cadenceMax(limits.postsPerWeekPerPublication)
  const zone = pub.timezone || browserZone()
  const noTopics = topics !== null && !topics.some((t) => t.isActive)
  const frequencies: Option<string>[] = [
    ...(FREQUENCIES.some((f) => f.key === frequency.key) ? [] : [{ value: frequency.key, label: frequency.label }]),
    ...FREQUENCIES.map((f) => ({
      value: f.key,
      label: f.label,
      locked: f.perDay && !limits.timesPerDayScheduleAllowed && f.key !== frequency.key ? 'Comes with Growth' : undefined,
    })),
  ]

  const switchToBrowserZone = () => {
    save({ timezone: browserZone() })
    // The button goes away once the zones match; focus moves to the switch.
    window.requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('.aptoggle [role="switch"]')?.focus({ preventScroll: true }),
    )
  }

  let topicsPart: ReactNode
  if (topics) topicsPart = <TopicsChoice pub={pub} topics={topics} setTopics={setTopics} />
  else if (topicsError || attempt > 0)
    // Stays a button while it loads again, so focus isn't dropped.
    topicsPart = (
      <button
        type="button"
        className={`tok${topicsError ? '' : ' wait'}`}
        aria-busy={!topicsError || undefined}
        onClick={() => topicsError && setAttempt((n) => n + 1)}
      >
        {topicsError ? 'your topics (couldn’t load, try again)' : 'your topics'}
      </button>
    )
  else topicsPart = <span className="tok wait">your topics</span>

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
      </div>
      <div className="page enter">
        <div className="narrow">
          <Link className="crumb st" style={stagger(0)} to={destinations.blog(pub.id)}>
            <Icon name="left" small />
            {pub.name}
          </Link>
          <div className="ph st" style={stagger(0)}>
            <div>
              <h1>Autopilot</h1>
              <p>Fresh ideas for {pub.name}, on a schedule.</p>
            </div>
            <div className="aptoggle">
              <span aria-hidden="true">{on ? 'On' : 'Off'}</span>
              <button
                type="button"
                className="switch"
                role="switch"
                aria-checked={on}
                aria-label={`Autopilot for ${pub.name}`}
                onClick={() =>
                  void save({ scoutEnabled: !on }, `Autopilot is ${on ? 'off' : 'on'} for ${pub.name}.`)
                }
              />
            </div>
          </div>

          <div className="card apcard st" style={stagger(1)}>
            <p className={`sentence${on ? '' : ' off'}`}>
              <Choice
                name="How often"
                value={frequency.key}
                label={frequency.label}
                options={frequencies}
                onPick={(key) => void save({ scoutSchedule: withFrequency(schedule, key) })}
              />
              {hour !== null && (
                <>
                  {' at '}
                  <Choice
                    name="At"
                    value={hour}
                    label={hourLabel(hour)}
                    options={HOURS.map((h) => ({ value: h, label: hourLabel(h) }))}
                    onPick={(h) => void save({ scoutSchedule: withHour(schedule, h) })}
                  />
                </>
              )}
              , look for ideas about {topicsPart} and{' '}
              <Choice
                name="Then"
                value={mode.mode}
                label={mode.phrase}
                options={MODES.map((m) => ({ value: m.mode, label: m.phrase }))}
                onPick={(m) => void save({ autoPublishMode: m })}
              />
              {mode.mode !== 'ideas-only' && (
                <>
                  ,{' '}
                  <Choice
                    name="How many"
                    value={pub.cadencePostsPerWeek}
                    label={cadenceLabel(pub.cadencePostsPerWeek)}
                    options={Array.from({ length: maxPerWeek }, (_, k) => ({ value: k + 1, label: cadenceLabel(k + 1) }))}
                    onPick={(n) => void save({ cadencePostsPerWeek: n })}
                  />
                </>
              )}
              .
            </p>
            {mode.mode === 'full-auto' ? (
              <div className="safety warn">
                <Icon name="alert" small /> Stories go live on {pub.name} without your review.
              </div>
            ) : (
              <div className="safety">
                <Icon name="shield" small /> Nothing is published without your review.
              </div>
            )}
            {on && noTopics && (
              <div className="safety warn">
                <Icon name="alert" small /> Pick a topic or two, so Autopilot knows what to look for.
              </div>
            )}
            <p className="apfoot">
              {on && pub.nextScoutAt ? `Next look ${upcomingAt(pub.nextScoutAt, new Date(), zone)}. ` : ''}
              Times are in {zone.replace(/_/g, ' ')}.
              {zone !== browserZone() && (
                <>
                  {' '}
                  <button type="button" className="linkbtn" onClick={switchToBrowserZone}>
                    Use {browserZone().replace(/_/g, ' ')}
                  </button>
                </>
              )}
            </p>
          </div>

          <Lately pub={pub} noTopics={noTopics} />
        </div>
      </div>
    </>
  )
}
