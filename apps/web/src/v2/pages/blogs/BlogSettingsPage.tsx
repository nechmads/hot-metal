import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { deletePublication, fetchComments } from '@/lib/api'
import type { PublicationConfig } from '@/lib/types'
import { Icon } from '../../icons'
import { useCopy } from '../../lib/copy'
import { errorText } from '../../lib/errors'
import { stagger } from '../../lib/stagger'
import { destinations } from '../../paths'
import { Dialog } from '../../shell/Dialog'
import { ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { Segmented } from '../../shell/Segmented'
import { SwitchRow } from '../../shell/SwitchRow'
import { useV2 } from '../../shell/V2Context'
import { DomainCard } from './DomainCard'
import { aboutChanges, aboutOf, type About } from './settings'
import { useBlogScope } from './useBlogScope'
import { usePubSave, type PubChanges } from './usePubSave'

const NAME_MAX = 80
const TAGLINE_MAX = 160

/** A feed's two addresses (RSS and Atom), each with a copy button. */
function FeedLinks({ base, full }: { base: string; full: boolean }) {
  const copy = useCopy()
  const suffix = full ? '/full' : ''
  return (
    <div className="feeds">
      {(['rss', 'atom'] as const).map((kind) => {
        const url = `${base}/${kind}${suffix}`
        return (
          <span key={kind} className="feed">
            <small>{kind === 'rss' ? 'RSS' : 'Atom'}</small>
            <a href={url} target="_blank" rel="noreferrer">
              <code>{url.replace(/^https:\/\//, '')}</code>
            </a>
            <button type="button" className="ib sm" aria-label={`Copy ${kind === 'rss' ? 'RSS' : 'Atom'} address`} onClick={() => void copy(url, 'Feed address')}>
              <Icon name="copy" small />
            </button>
          </span>
        )
      })}
    </div>
  )
}

/** Name, line, description, author and tone, saved as the writer types. */
function AboutCard({
  pub,
  save,
  lastConfirmed,
}: {
  pub: PublicationConfig
  save: (changes: PubChanges) => Promise<boolean>
  lastConfirmed: () => PublicationConfig | null
}) {
  const [about, setAbout] = useState<About>(() => aboutOf(pub))
  // What the server has (or is being sent), so only real changes are saved.
  const sent = useRef<About>(aboutOf(pub))
  // Only the latest save may say "Saved".
  const latest = useRef(0)
  // Fields already reported as changed: typing autosaves often, so each counts once a visit.
  const reported = useRef(new Set<string>())
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const ids = { name: useId(), tagline: useId(), description: useId(), author: useId(), tone: useId(), nameErr: useId() }

  const flush = useRef<() => void>(() => {})
  flush.current = () => {
    const changes = aboutChanges(sent.current, about)
    if (!changes) return
    sent.current = { ...sent.current, ...about }
    const mine = ++latest.current
    setState('saving')
    void save(changes).then((ok) => {
      if (ok) {
        for (const field of Object.keys(changes)) {
          if (reported.current.has(field)) continue
          reported.current.add(field)
          AnalyticsManager.track(AnalyticsEvent.PublicationSettingsUpdated, { publicationId: pub.id, field })
        }
        if (mine === latest.current) setState((s) => (s === 'saving' ? 'saved' : s))
        return
      }
      // A failed save drops the ones queued behind it, so compare against
      // what the server really has: the next edit or blur sends it all again.
      const confirmed = lastConfirmed()
      if (confirmed) sent.current = aboutOf(confirmed)
      setState('error')
    })
  }
  useEffect(() => {
    const t = window.setTimeout(() => flush.current(), 800)
    return () => window.clearTimeout(t)
  }, [about])
  // Leaving the page saves what was typed.
  useEffect(() => () => flush.current(), [])

  const set = (key: keyof About) => (e: { target: { value: string } }) => {
    const value = e.target.value
    setAbout((a) => ({ ...a, [key]: value }))
  }
  const noName = !about.name.trim()

  return (
    <div className="card setcard about">
      <p className="savestate" aria-live="polite">
        {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'error' ? 'Not saved' : ''}
      </p>
      <label htmlFor={ids.name}>Name</label>
      <input
        id={ids.name}
        className="tf"
        value={about.name}
        maxLength={NAME_MAX}
        onChange={set('name')}
        onBlur={() => flush.current()}
        aria-invalid={noName || undefined}
        aria-describedby={noName ? ids.nameErr : undefined}
      />
      {noName && (
        <p className="lerr" id={ids.nameErr}>
          A blog needs a name. The last one is kept until you type a new one.
        </p>
      )}
      <label htmlFor={ids.tagline}>Line</label>
      <input
        id={ids.tagline}
        className="tf"
        value={about.tagline}
        maxLength={TAGLINE_MAX}
        placeholder="A few words under the name"
        onChange={set('tagline')}
        onBlur={() => flush.current()}
      />
      <label htmlFor={ids.description}>About</label>
      <textarea
        id={ids.description}
        className="tf"
        rows={3}
        value={about.description}
        placeholder="What the blog is about. Autopilot reads this too."
        onChange={set('description')}
        onBlur={() => flush.current()}
      />
      <label htmlFor={ids.author}>Author</label>
      <input
        id={ids.author}
        className="tf"
        value={about.defaultAuthor}
        placeholder="The name on each post"
        onChange={set('defaultAuthor')}
        onBlur={() => flush.current()}
      />
      <label htmlFor={ids.tone}>Tone for Autopilot</label>
      <textarea
        id={ids.tone}
        className="tf"
        rows={2}
        value={about.writingTone}
        placeholder="Anything Autopilot should keep in mind when it writes, like “short, no jargon”."
        onChange={set('writingTone')}
        onBlur={() => flush.current()}
      />
    </div>
  )
}

function DeleteDialog({ pub, onClose }: { pub: PublicationConfig; onClose: () => void }) {
  const { reloadPubs, toast } = useV2()
  const navigate = useNavigate()
  const heading = useId()
  const typedId = useId()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const matches = typed.trim().toLowerCase() === pub.name.trim().toLowerCase()

  const remove = async () => {
    if (!matches || busy) return
    setBusy(true)
    setError(null)
    try {
      await deletePublication(pub.id)
      AnalyticsManager.track(AnalyticsEvent.PublicationDeleted, { publicationId: pub.id })
      toast(`${pub.name} is deleted.`)
      navigate(destinations.blogs(), { replace: true })
      reloadPubs()
    } catch (err) {
      setError(errorText(err, 'Couldn’t delete the blog. Try again.'))
      setBusy(false)
    }
  }

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void remove()
          }}
        >
          <h2 id={heading}>Delete {pub.name}?</h2>
          <p className="dtext">
            {pub.name} goes offline for readers, and its topics and ideas are deleted. Your stories stay in Stories. This
            can’t be undone.
          </p>
          <label className="dlabel" htmlFor={typedId}>
            Type <b>{pub.name}</b> to confirm
          </label>
          <input
            id={typedId}
            className="tf"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            data-autofocus
          />
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" onClick={() => !busy && close()}>
              Keep it
            </button>
            <button type="submit" className="vbtn danger" aria-disabled={!matches || busy || undefined} aria-busy={busy || undefined}>
              {busy ? 'Deleting…' : 'Delete blog'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/**
 * A blog's settings: about, address and domain, feeds, comments, and delete.
 * Autopilot and Voice have their own pages.
 */
export function BlogSettingsPage() {
  const { id = '' } = useParams()
  return <BlogSettingsFor key={id} id={id} />
}

function BlogSettingsFor({ id }: { id: string }) {
  const { pubs, pubsError, reloadPubs } = useV2()
  const pub = pubs?.find((p) => p.id === id) ?? null
  useBlogScope(pub, destinations.blogSettings)
  const { save, lastConfirmed } = usePubSave(pub)
  const copy = useCopy()
  const [deleting, setDeleting] = useState(false)
  const [waiting, setWaiting] = useState<number | null>(null)
  const commentsOn = pub?.commentsEnabled ?? false

  useEffect(() => {
    if (!commentsOn) {
      setWaiting(null)
      return
    }
    let cancelled = false
    fetchComments(id, 'pending').then(
      (c) => !cancelled && setWaiting(c.length),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [id, commentsOn])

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

  const home = `https://${pub.slug}.hotmetalapp.com`
  const saveSetting = (changes: PubChanges, success?: string) =>
    void save(changes, success).then((ok) => {
      if (!ok) return
      for (const field of Object.keys(changes))
        AnalyticsManager.track(AnalyticsEvent.PublicationSettingsUpdated, { publicationId: pub.id, field })
    })
  const toggleFeed = (feedType: 'partial' | 'full') => {
    const key = feedType === 'full' ? 'feedFullEnabled' : 'feedPartialEnabled'
    const enabled = !pub[key]
    void save({ [key]: enabled }).then((ok) => {
      if (ok) AnalyticsManager.track(AnalyticsEvent.FeedToggled, { publicationId: pub.id, feedType, enabled })
    })
  }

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
              <h1>Settings</h1>
              <p>How {pub.name} looks to readers, and where it lives.</p>
            </div>
          </div>

          <div className="st" style={stagger(1)}>
            <AboutCard pub={pub} save={save} lastConfirmed={lastConfirmed} />
          </div>

          <div className="sec st" style={stagger(2)}>
            <h2>Address</h2>
          </div>
          <div className="st" style={stagger(2)}>
            <div className="card setcard">
              <div className="shead">
                <span className="grow">
                  <b>{pub.slug}.hotmetalapp.com</b>
                  <small>{pub.customDomain && pub.domainStatus === 'active' ? 'Still works, and sends readers to your domain' : 'Your blog’s address'}</small>
                </span>
                <button type="button" className="ib" aria-label="Copy address" onClick={() => void copy(home, 'Address')}>
                  <Icon name="copy" small />
                </button>
              </div>
            </div>
            <DomainCard pub={pub} />
          </div>

          <div className="sec st" style={stagger(3)}>
            <h2>Feeds</h2>
          </div>
          <div className="card setcard st" style={stagger(3)}>
            <SwitchRow
              label="Feed with excerpts"
              hint="Titles and a short excerpt, for feed readers"
              on={pub.feedPartialEnabled}
              onToggle={() => toggleFeed('partial')}
            >
              <FeedLinks base={home} full={false} />
            </SwitchRow>
            <SwitchRow label="Feed with full posts" hint="Every post in full" on={pub.feedFullEnabled} onToggle={() => toggleFeed('full')}>
              <FeedLinks base={home} full />
            </SwitchRow>
          </div>

          <div className="sec st" style={stagger(4)}>
            <h2>Comments</h2>
          </div>
          <div className="card setcard st" style={stagger(4)}>
            <SwitchRow
              label="Let readers comment"
              on={pub.commentsEnabled}
              onToggle={() =>
                saveSetting({ commentsEnabled: !pub.commentsEnabled }, pub.commentsEnabled ? 'Comments are off.' : 'Comments are on.')
              }
            >
              <div className="smod">
                <Segmented
                  label="New comments"
                  value={pub.commentsModeration}
                  onChange={(m) => saveSetting({ commentsModeration: m })}
                  options={[
                    { value: 'pre-approve', label: 'I approve each one' },
                    { value: 'auto-approve', label: 'Show right away' },
                  ]}
                />
              </div>
            </SwitchRow>
          </div>
          <div className="st" style={stagger(4)}>
            <Link className="linkrow" to={destinations.comments(pub.id)}>
              <span className="grow">
                <b>Comments</b>
                <small>{waiting ? `${waiting} waiting for you` : 'Approve or remove comments'}</small>
              </span>
              <Icon name="arrow" small className="arr" />
            </Link>
          </div>

          <div className="sec st" style={stagger(5)}>
            <h2>Writing</h2>
          </div>
          <div className="card setcard st" style={stagger(5)}>
            <SwitchRow
              label="Partner can add images"
              hint="Diagrams, charts and pictures, only where they help. Each one counts toward today’s images."
              on={pub.writerImagesEnabled}
              onToggle={() =>
                saveSetting(
                  { writerImagesEnabled: !pub.writerImagesEnabled },
                  pub.writerImagesEnabled ? 'The partner won’t add images.' : 'The partner can add images.',
                )
              }
            />
          </div>

          <div className="dangerzone st" style={stagger(6)}>
            <button type="button" className="linkbtn" onClick={() => setDeleting(true)}>
              Delete this blog
            </button>
          </div>
        </div>
      </div>
      {deleting && <DeleteDialog pub={pub} onClose={() => setDeleting(false)} />}
    </>
  )
}
