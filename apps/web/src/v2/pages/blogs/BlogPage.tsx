import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useParams } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { fetchComments, fetchPublishedPosts, fetchStyles, reprovisionPublication, updatePublication } from '@/lib/api'
import type { AdminComment, PublicationConfig } from '@/lib/types'
import { userStore$ } from '@/stores/user-store'
import { useStoriesData } from '../../data/useStoriesData'
import { Icon } from '../../icons'
import { asLook, BlogMock, LOOKS, lookName, type LookId } from '../../looks/BlogMock'
import { blogHost, blogReady, postUrl } from '../../lib/blog-url'
import { errorText } from '../../lib/errors'
import { stagger } from '../../lib/stagger'
import { relativeTime } from '../../lib/time'
import { destinations } from '../../paths'
import { ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { useV2 } from '../../shell/V2Context'
import { modeOf } from './autopilot'
import { blogContent, setupState } from './blogData'
import { BlogPreview } from './BlogPreview'
import { commentsIn } from './comments'
import { useBlogScope } from './useBlogScope'

type Post = { id: string; title: string; slug: string; createdAt: string }

/**
 * The blog's real posts, newest first, once its site can be asked. undefined
 * while loading (or while the site is being set up), null when it couldn't be
 * asked.
 */
function usePosts(pub: PublicationConfig | null) {
  const id = pub?.id
  const ready = pub ? blogReady(pub) : false
  // Kept with the blog it's for, so another blog's posts never show while this one's load.
  const [loaded, setLoaded] = useState<{ id: string; posts: Post[] | null } | null>(null)
  useEffect(() => {
    if (!id || !ready) return
    let cancelled = false
    fetchPublishedPosts(id).then(
      (list) => !cancelled && setLoaded({ id, posts: [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }),
      () => !cancelled && setLoaded({ id, posts: null }),
    )
    return () => {
      cancelled = true
    }
  }, [id, ready])
  return ready && loaded && loaded.id === id ? loaded.posts : undefined
}

/** The blog's comments, or null when they couldn't be loaded. */
function useComments(pubId: string | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; comments: AdminComment[] | null } | null>(null)
  useEffect(() => {
    if (!pubId) return
    let cancelled = false
    fetchComments(pubId).then(
      (list) => !cancelled && setLoaded({ id: pubId, comments: list }),
      () => !cancelled && setLoaded({ id: pubId, comments: null }),
    )
    return () => {
      cancelled = true
    }
  }, [pubId])
  return loaded && loaded.id === pubId ? loaded.comments : undefined
}

const POSTS_SHOWN = 4
const COMMENTS_SHOWN = 3

/** The newest posts on the live blog, each linking to it. */
function LatestPosts({ pub, posts }: { pub: PublicationConfig; posts: Post[] | null | undefined }) {
  const shown = posts?.filter((p) => p.title?.trim()).slice(0, POSTS_SHOWN) ?? []
  return (
    <section className="card widget" aria-labelledby={`latest-posts-${pub.id}`}>
      <div className="wh">
        <h2 id={`latest-posts-${pub.id}`}>Latest posts</h2>
        <Link to={destinations.stories('published')}>
          Published stories <Icon name="arrow" small />
        </Link>
      </div>
      {!blogReady(pub) ? (
        <p className="wempty">Posts show here once the blog is set up.</p>
      ) : posts === undefined ? (
        <p className="wempty">…</p>
      ) : posts === null ? (
        <p className="wempty">Couldn’t load the blog’s posts.</p>
      ) : shown.length === 0 ? (
        <p className="wempty">Nothing published yet.</p>
      ) : (
        <ul>
          {shown.map((p) => {
            const at = Date.parse(p.createdAt)
            return (
              <li key={p.id}>
                <a href={postUrl(pub, p.slug)} target="_blank" rel="noreferrer">
                  <span className="t">{p.title.trim()}</span>
                  <small>{Number.isNaN(at) ? '' : relativeTime(Math.floor(at / 1000))}</small>
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** The newest comments readers left, with how many wait for approval. */
function LatestComments({ pub, comments }: { pub: PublicationConfig; comments: AdminComment[] | null | undefined }) {
  const { shown, waiting } = commentsIn(comments ?? [], 'all')
  return (
    <section className="card widget" aria-labelledby={`latest-comments-${pub.id}`}>
      <div className="wh">
        <h2 id={`latest-comments-${pub.id}`}>
          Comments
          {waiting > 0 && <span className="vtag warn">{waiting} waiting</span>}
        </h2>
        <Link to={destinations.comments(pub.id)}>
          {waiting > 0 ? 'Review' : 'See all'} <Icon name="arrow" small />
        </Link>
      </div>
      {comments === undefined ? (
        <p className="wempty">…</p>
      ) : comments === null ? (
        <p className="wempty">Couldn’t load comments.</p>
      ) : shown.length === 0 ? (
        <p className="wempty">{pub.commentsEnabled ? 'No comments yet.' : 'Comments are off for this blog.'}</p>
      ) : (
        <ul>
          {shown.slice(0, COMMENTS_SHOWN).map((c) => (
            <li key={c.id} className="cmt">
              <div className="cm">
                <b>{c.authorName || 'Someone'}</b>
                {c.status === 'pending' && <span className="vtag warn">Waiting</span>}
                <small>{relativeTime(c.createdAt)}</small>
              </div>
              <p>{c.content}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** The name of the voice the blog writes in. */
function useVoiceName(styleId: string | null | undefined) {
  const user = useValue(userStore$.user)
  const [loaded, setLoaded] = useState<{ id: string; name: string | null } | null>(null)
  useEffect(() => {
    if (!styleId) return
    let cancelled = false
    fetchStyles().then(
      (styles) => !cancelled && setLoaded({ id: styleId, name: styles.find((s) => s.id === styleId)?.name ?? null }),
      () => !cancelled && setLoaded({ id: styleId, name: null }),
    )
    return () => {
      cancelled = true
    }
  }, [styleId])
  if (!styleId) return user?.defaultStyleId ? 'Your default voice' : 'Not set'
  if (loaded?.id !== styleId) return '…'
  return loaded.name ?? 'A voice that was deleted'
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
 * One blog: its address and the ways in (settings, voice, Autopilot) beside a
 * small live preview, the eight looks to try on it, then its latest posts and
 * comments.
 */
export function BlogPage() {
  const { id = '' } = useParams()
  const { pubs, pubsError, reloadPubs, upsertPub, toast, layer } = useV2()
  const pub = pubs?.find((p) => p.id === id) ?? null
  const { data } = useStoriesData()
  const posts = usePosts(pub)
  const comments = useComments(pub?.id)
  const titles = posts?.map((p) => p.title?.trim()).filter((t): t is string => !!t)
  const voice = useVoiceName(pub?.styleId)

  useBlogScope(pub, destinations.blog)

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
      AnalyticsManager.track(AnalyticsEvent.PublicationTemplateChanged, {
        publicationId: pub.id,
        templateId: trying,
        templateName: lookName(trying),
      })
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
        <div className="bhero">
          <div className="bhead st" style={stagger(0)}>
            <h1>{pub.name}</h1>
            {pub.tagline?.trim() && <p className="tagline">{pub.tagline}</p>}
            <div className="addr-row">
              <span className="addr">
                <Icon name="globe" small />
                <span className="host">{host}</span>
                <button type="button" className="ib" aria-label="Copy address" title="Copy address" onClick={() => void copyAddress()}>
                  <Icon name="copy" small />
                </button>
              </span>
              {blogReady(pub) && (
                <a className="vbtn line sm" href={`https://${host}`} target="_blank" rel="noreferrer">
                  <Icon name="ext" small /> Visit blog
                </a>
              )}
            </div>
            <SetupNote pub={pub} />
            <div className="rows tight">
              <Link className="linkrow" to={destinations.blogSettings(pub.id)}>
                <span className="ic">
                  <Icon name="sliders" />
                </span>
                <span className="grow">
                  <b>Settings</b>
                  <small>{pub.customDomain && pub.domainStatus === 'active' ? pub.customDomain : 'Name, address, feeds, comments'}</small>
                </span>
                <Icon name="arrow" small className="arr" />
              </Link>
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
              <Link className="linkrow" to={destinations.autopilot(pub.id)}>
                <span className="ic">
                  <Icon name="spark" />
                </span>
                <span className="grow">
                  <b>Autopilot</b>
                  <small>{pub.scoutEnabled ? `On · ${modeOf(pub.autoPublishMode).short}` : 'Off'}</small>
                </span>
                <Icon name="arrow" small className="arr" />
              </Link>
            </div>
          </div>
          <div className="bprev st" style={stagger(1)}>
            <BlogPreview key={pub.id} name={pub.name} host={host} look={shown} content={content} />
          </div>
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

        <div className="widgets st" style={stagger(4)}>
          <LatestPosts pub={pub} posts={posts} />
          <LatestComments pub={pub} comments={comments} />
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
