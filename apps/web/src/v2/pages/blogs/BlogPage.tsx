import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { fetchPublishedPosts, fetchStyles, reprovisionPublication, updatePublication } from '@/lib/api'
import type { AutoPublishMode, PublicationConfig } from '@/lib/types'
import { userStore$ } from '@/stores/user-store'
import { useStoriesData } from '../../data/useStoriesData'
import { Icon } from '../../icons'
import { asLook, BlogMock, LOOKS, lookName, type LookId } from '../../looks/BlogMock'
import { BlogBrowser } from '../../looks/Stage'
import { blogHost, blogReady } from '../../lib/blog-url'
import { errorText } from '../../lib/errors'
import { stagger } from '../../lib/stagger'
import { destinations } from '../../paths'
import { ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { useV2 } from '../../shell/V2Context'
import { blogContent, setupState } from './blogData'

const AUTOPILOT_MODE: Record<AutoPublishMode, string> = {
  'ideas-only': 'Suggests ideas',
  draft: 'Writes drafts for you to review',
  'full-auto': 'Writes and publishes',
}

/** The blog's real post titles, newest first, once its site can be asked. */
function usePostTitles(pub: PublicationConfig | null) {
  const id = pub?.id
  const ready = pub ? blogReady(pub) : false
  const [titles, setTitles] = useState<string[] | undefined>(undefined)
  useEffect(() => {
    setTitles(undefined)
    if (!id || !ready) return
    let cancelled = false
    fetchPublishedPosts(id).then(
      (posts) => {
        if (cancelled) return
        setTitles(
          [...posts]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((p) => p.title?.trim())
            .filter((t): t is string => !!t),
        )
      },
      () => {
        // The stories published from Hot Metal stand in.
      },
    )
    return () => {
      cancelled = true
    }
  }, [id, ready])
  return titles
}

/** The name of the voice the blog writes in. */
function useVoiceName(styleId: string | null | undefined) {
  const user = useValue(userStore$.user)
  const [name, setName] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    setName(undefined)
    if (!styleId) return
    let cancelled = false
    fetchStyles().then(
      (styles) => !cancelled && setName(styles.find((s) => s.id === styleId)?.name ?? null),
      () => !cancelled && setName(null),
    )
    return () => {
      cancelled = true
    }
  }, [styleId])
  if (!styleId) return user?.defaultStyleId ? 'Your default voice' : 'Not set'
  return name === undefined ? '…' : (name ?? 'A voice that was deleted')
}

/** Shown while the blog's site is being set up, or when setting it up failed. */
function SetupNote({ pub }: { pub: PublicationConfig }) {
  const { upsertPub, watchSetup, toast } = useV2()
  const [retrying, setRetrying] = useState(false)
  const state = setupState(pub)
  const provisioning = state === 'provisioning'
  useEffect(() => {
    if (provisioning) watchSetup(pub.id)
  }, [provisioning, pub.id, watchSetup])

  if (provisioning) {
    return (
      <p className="pnote st" role="status">
        <span className="spin" aria-hidden="true" />
        Setting up your blog. This usually takes about a minute.
      </p>
    )
  }
  if (state !== 'failed') return null
  const retry = async () => {
    setRetrying(true)
    try {
      await reprovisionPublication(pub.id)
      upsertPub({ ...pub, cmsProvisioningStatus: 'provisioning' })
      watchSetup(pub.id, true)
    } catch (err) {
      toast(errorText(err, 'Couldn’t start setting it up again. Try again in a moment.'), 'error')
    } finally {
      setRetrying(false)
    }
  }
  return (
    <p className="pnote bad st" role="alert">
      Setting up this blog didn’t finish.{' '}
      <button type="button" className="vbtn ghost sm" disabled={retrying} onClick={() => void retry()}>
        {retrying ? 'Starting…' : 'Try again'}
      </button>
    </p>
  )
}

/**
 * One blog: a live preview with its latest stories, the eight looks to try
 * on it, and links to its voice and Autopilot.
 */
export function BlogPage() {
  const { id = '' } = useParams()
  const { pubs, pubsError, reloadPubs, scope, setScope, upsertPub, toast, layer } = useV2()
  const navigate = useNavigate()
  const pub = pubs?.find((p) => p.id === id) ?? null
  const { data } = useStoriesData()
  const titles = usePostTitles(pub)
  const voice = useVoiceName(pub?.styleId)

  // Opening a blog's page makes it the scope; picking another scope here
  // goes to that scope's page.
  const synced = useRef<string | null>(null)
  useEffect(() => {
    if (!pub) return
    if (synced.current !== pub.id) {
      synced.current = pub.id
      if (scope !== pub.id) setScope(pub.id)
      return
    }
    if (scope !== pub.id) navigate(scope === 'all' ? destinations.blogs() : destinations.blog(scope))
  }, [pub, scope, setScope, navigate])

  const [trying, setTrying] = useState<LookId | null>(null)
  const [saving, setSaving] = useState(false)
  // A failed save puts focus back on "Use this look" (it was disabled while saving).
  const applyButton = useRef<HTMLButtonElement>(null)
  const refocusApply = useRef(false)
  useEffect(() => {
    if (saving || !refocusApply.current) return
    refocusApply.current = false
    applyButton.current?.focus({ preventScroll: true })
  }, [saving])
  useEffect(() => setTrying(null), [id])
  // Closing the "Trying…" bar puts focus back on the look in use (marked in
  // the DOM, as Escape may run before the page has re-rendered).
  const looks = useRef<HTMLDivElement>(null)
  const stopTrying = useCallback(() => {
    setTrying(null)
    window.requestAnimationFrame(() =>
      looks.current?.querySelector<HTMLElement>('[data-in-use]')?.focus({ preventScroll: true }),
    )
  }, [])
  // Escape cancels trying a look, unless a menu, dialog or the flow is open over the page.
  useEffect(() => {
    if (!trying || saving) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('.v2 .pop, .v2 .scrim, .v2 .flow')) return
      stopTrying()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [trying, saving, stopTrying])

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

  const host = blogHost(pub)
  const inUse = asLook(pub.templateId)
  const shown = trying ?? inUse
  const content = blogContent(pub, data?.sessions, titles)
  const pick = (look: LookId) => setTrying(look === inUse ? null : look)

  const apply = async () => {
    if (!trying) return
    setSaving(true)
    try {
      upsertPub(await updatePublication(pub.id, { templateId: trying }))
      stopTrying()
      toast(`${pub.name} now uses ${lookName(trying)}.`)
    } catch (err) {
      refocusApply.current = true
      toast(errorText(err, 'Couldn’t change the look. Try again.'), 'error')
    } finally {
      setSaving(false)
    }
  }

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(`https://${host}`)
      toast('Address copied.')
    } catch {
      toast('Couldn’t copy. Your browser didn’t allow it.', 'error')
    }
  }

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
      </div>
      <div className="page enter">
        <div className="ph st" style={stagger(0)}>
          <div>
            <h1>{pub.name}</h1>
            <div className="addr-row">
              <span className="addr">
                <Icon name="globe" small />
                {host}
                <button type="button" className="ib" aria-label="Copy address" title="Copy address" onClick={() => void copyAddress()}>
                  <Icon name="copy" small />
                </button>
              </span>
            </div>
          </div>
          {blogReady(pub) && (
            <a className="vbtn line" href={`https://${host}`} target="_blank" rel="noreferrer">
              <Icon name="ext" small /> Visit blog
            </a>
          )}
        </div>
        <SetupNote pub={pub} />

        <div className="st" style={stagger(1)}>
          <BlogBrowser host={host} look={shown} content={content} />
        </div>
        <div className="prevcap st" style={stagger(1)}>
          <span>{content.titles.length ? 'Preview with your latest stories' : 'Preview with sample stories'}</span>
        </div>

        <div className="sec st" style={stagger(2)}>
          <h2>Look</h2>
          <span className="faint">Click one to try it</span>
        </div>
        <div className="looks st" style={stagger(3)} ref={looks}>
          {LOOKS.map((l) => (
            <button
              key={l.id}
              type="button"
              className="look"
              aria-pressed={shown === l.id}
              data-in-use={l.id === inUse || undefined}
              disabled={saving}
              onClick={() => pick(l.id)}
            >
              <span className="th">
                <BlogMock look={l.id} content={content} />
                {shown === l.id && (
                  <span className="chk">
                    <Icon name="check" small />
                  </span>
                )}
              </span>
              <span className="nm">
                {l.name}
                {l.id === inUse && <small>In use</small>}
              </span>
            </button>
          ))}
        </div>

        <div className="rows st" style={stagger(4)}>
          <Link className="linkrow" to={destinations.voice()}>
            <span className="ic">
              <Icon name="wave" />
            </span>
            <span className="grow">
              <b>Voice</b>
              <small>{voice}</small>
            </span>
            <Icon name="arrow" small className="arr" />
          </Link>
          <Link className="linkrow" to={destinations.blogSettings(pub.id)}>
            <span className="ic">
              <Icon name="spark" />
            </span>
            <span className="grow">
              <b>Autopilot</b>
              <small>{pub.scoutEnabled ? `On · ${AUTOPILOT_MODE[pub.autoPublishMode] ?? 'Finds ideas'}` : 'Off'}</small>
            </span>
            <Icon name="arrow" small className="arr" />
          </Link>
          <Link className="linkrow" to={destinations.blogSettings(pub.id)}>
            <span className="ic">
              <Icon name="sliders" />
            </span>
            <span className="grow">
              <b>Settings</b>
              <small>Address, comments, feeds and more</small>
            </span>
            <Icon name="arrow" small className="arr" />
          </Link>
        </div>
      </div>

      {/* Always mounted, so a screen reader hears when a look is being tried. */}
      <p className="sr" role="status">
        {trying ? `Trying ${lookName(trying)}. Use this look keeps it; Cancel or Escape goes back.` : ''}
      </p>
      {trying &&
        layer &&
        createPortal(
          <div className="applybar" role="region" aria-label="Try a look">
            <span>
              Trying <b>{lookName(trying)}</b>
            </span>
            <button type="button" className="vbtn ghost sm" disabled={saving} onClick={stopTrying}>
              Cancel
            </button>
            <button ref={applyButton} type="button" className="vbtn amber sm" disabled={saving} onClick={() => void apply()}>
              {saving ? 'Saving…' : 'Use this look'}
            </button>
          </div>,
          layer,
        )}
    </>
  )
}
