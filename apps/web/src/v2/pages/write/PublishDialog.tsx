import { useCallback, useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Link } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { fetchCmsPost, fetchPublication, generateSeo, publishDraft, QuotaExceededError } from '@/lib/api'
import type { PublicationConfig, SeoSuggestion, Session, SocialShareResult } from '@/lib/types'
import { userStore$ } from '@/stores/user-store'
import { Icon } from '../../icons'
import { PLACEHOLDER_TAGLINE } from '../../looks/BlogMock'
import { LookFan } from '../../looks/LookFan'
import { blogHost, blogReady, POST_SLUG, postUrl, slugify } from '../../lib/blog-url'
import { confetti } from '../../lib/confetti'
import { errorText } from '../../lib/errors'
import { destinations } from '../../paths'
import { Dialog } from '../../shell/Dialog'
import { Popover } from '../../shell/Popover'
import { BlogAvatar } from '../../shell/ScopeSwitcher'
import { useV2 } from '../../shell/V2Context'
import { useStartBlog } from '../blogs/useStartBlog'
import { ExportTiles } from './ExportTiles'
import { SocialShare, useSocialShare, type SocialShareState } from './SocialShare'

export interface PublishedPost {
  postId: string
  publicationId: string
  slug: string
}

interface PublishDialogProps {
  session: Session
  title: string
  /** The Markdown of the version on screen; null while it loads. */
  body: string | null
  /** The version on screen when the dialog opened (the one published), and the newest one. */
  version: number
  latest: number
  /** The story is already live: the dialog shares it and updates it instead of publishing. */
  live: boolean
  /** A live story was changed here since it went live (edited, revised or given a new image). */
  changed: boolean
  /** A chat turn is running and may save a new version. */
  partnerWriting: boolean
  /** An earlier publish may have gone live without being recorded; publishing again could post twice. */
  unconfirmed: boolean
  onUnconfirmed: () => void
  onPublished: (post: PublishedPost) => void
  onClose: () => void
}

/** How long Publish waits for the generated hook, summary and tags before going without them. */
const SEO_WAIT_MS = 12000
/** The server's message when the post went out but recording it failed (PUBLISH_UNKNOWN). */
const UNKNOWN_OUTCOME = /published but bookkeeping failed/i

type Field = keyof SeoSuggestion
const NONE: SeoSuggestion = { hook: '', excerpt: '', tags: '' }

function socialLine(r: SocialShareResult): string {
  const name = r.platform === 'linkedin' ? 'LinkedIn' : 'X'
  return r.success ? `Shared on ${name}` : `${name}: ${r.error || 'couldn’t share it'}`
}

function trackSocial(share: SocialShareState, results: SocialShareResult[] | undefined, publicationId: string) {
  for (const r of results ?? []) {
    if (!r.success) continue
    if (r.platform === 'linkedin')
      AnalyticsManager.track(AnalyticsEvent.LinkedInPostPublished, {
        publicationId,
        postMode: 'link',
        usedAiOptimize: share.nets.linkedin.generated && !share.nets.linkedin.edited,
      })
    else
      AnalyticsManager.track(AnalyticsEvent.TwitterPostPublished, {
        publicationId,
        usedAiGenerate: share.nets.x.generated && !share.nets.x.edited,
        // Counted as X counts it: the text, a space and the link.
        tweetLength: share.nets.x.text.trim().length + 24,
      })
  }
}

/** True while mounted; survives StrictMode's mount, unmount, mount. */
function useMounted() {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return mounted
}

/** Run `fn` once per dialog, even under StrictMode's double effects (it may cost an AI call). */
function useOnce(fn: () => void) {
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    fn()
  }, [])
}

/** The blog this goes to; a menu when there's more than one. */
function BlogPicker({
  pubs,
  pub,
  onPick,
  disabled,
}: {
  pubs: PublicationConfig[]
  pub: PublicationConfig
  onPick: (id: string) => void
  disabled: boolean
}) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const inner = (
    <>
      <BlogAvatar pub={pub} />
      <span className="dn">
        <b>{pub.name}</b>
        <small>{blogHost(pub)}</small>
      </span>
    </>
  )
  if (pubs.length < 2) return <div className="dest">{inner}</div>
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="dest"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Publish to ${pub.name}. Change`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {inner}
        <span className="chev">
          <Icon name="down" small />
        </span>
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="Publish to">
          <div className="cap" aria-hidden="true">
            Publish to
          </div>
          {pubs.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={p.id === pub.id}
              onClick={() => {
                setOpen(false)
                anchor.current?.focus()
                onPick(p.id)
              }}
            >
              <BlogAvatar pub={p} />
              {p.name}
              {p.id === pub.id && (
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

function Header({ id, title, heading, onClose, busy }: { id: string; title: string; heading: string; onClose: () => void; busy: boolean }) {
  return (
    <div className="dlg-h">
      <div>
        <h2 id={id}>{heading}</h2>
        <p className="sub">{title}</p>
      </div>
      <button type="button" className="ib" onClick={onClose} aria-label="Close" disabled={busy}>
        <Icon name="x" small />
      </button>
    </div>
  )
}

interface BodyProps extends Omit<PublishDialogProps, 'onClose'> {
  headingId: string
  close: () => void
  busy: boolean
  setBusy: Dispatch<SetStateAction<boolean>>
}

/** Publishing a story that isn't live yet. */
function PublishBody({
  session,
  title,
  body,
  version,
  latest,
  partnerWriting,
  unconfirmed,
  onUnconfirmed,
  onPublished,
  headingId,
  close,
  busy,
  setBusy,
}: BodyProps) {
  const { pubs: list, scopedPub, layer, upsertPub, watchSetup } = useV2()
  const mounted = useMounted()
  const startBlog = useStartBlog()
  const userName = useValue(userStore$.user)?.name?.trim()
  const [pubId, setPubId] = useState<string | null>(null)
  const preferred =
    list?.find((p) => p.id === session.publicationId) ?? list?.find((p) => p.id === scopedPub?.id) ?? list?.[0] ?? null
  const pub = list?.find((p) => p.id === pubId) ?? preferred
  const ready = !!pub && blogReady(pub)
  const setupFailed = pub?.cmsProvisioningStatus === 'failed'

  // While the blog is being set up, keep checking on it so Publish opens up by itself.
  const settingUp = pub && !ready && !setupFailed ? pub.id : null
  useEffect(() => {
    if (settingUp) watchSetup(settingUp)
  }, [settingUp, watchSetup])

  const [slug, setSlug] = useState(() => slugify(title) || `story-${Date.now().toString(36)}`)
  const slugOk = POST_SLUG.test(slug)
  const [fields, setFields] = useState<SeoSuggestion>(NONE)
  const [seoLoading, setSeoLoading] = useState(true)
  const edited = useRef<Record<Field, boolean>>({ hook: false, excerpt: false, tags: false })
  const fieldsRef = useRef(fields)
  useEffect(() => {
    fieldsRef.current = fields
  })
  const seo = useRef<Promise<SeoSuggestion | null>>(Promise.resolve(null))
  const seoResult = useRef<SeoSuggestion | null>(null)

  // The hook, summary and tags are written for the writer as the dialog opens.
  useOnce(() => {
    AnalyticsManager.track(AnalyticsEvent.PublishModalOpened, { isUpdate: false })
    seo.current = generateSeo(session.id).then(
      (s) => {
        seoResult.current = s
        AnalyticsManager.track(AnalyticsEvent.SeoAutoGenerated)
        if (mounted.current) {
          setFields((f) => ({
            hook: edited.current.hook ? f.hook : s.hook || f.hook,
            excerpt: edited.current.excerpt ? f.excerpt : s.excerpt || f.excerpt,
            tags: edited.current.tags ? f.tags : s.tags || f.tags,
          }))
          setSeoLoading(false)
        }
        return s
      },
      () => {
        if (mounted.current) setSeoLoading(false)
        return null
      },
    )
  })

  /** Shimmers a field while its text is still being written and the writer hasn't typed one. */
  const generating = (k: Field) => (seoLoading && !fields[k].trim() ? 'gen' : undefined)
  /** A field's final value: the writer's text, else the generated one. */
  const value = (k: Field) => (edited.current[k] ? fieldsRef.current[k] : seoResult.current?.[k] || fieldsRef.current[k]).trim()
  const hook = useCallback(async () => {
    if (!edited.current.hook) await Promise.race([seo.current, new Promise((r) => setTimeout(r, SEO_WAIT_MS))])
    return value('hook') || undefined
  }, [])
  const share = useSocialShare(session.id, hook, title)

  const setField = (k: Field, v: string) => {
    edited.current[k] = true
    setFields((f) => ({ ...f, [k]: v }))
  }

  const [details, setDetails] = useState(false)
  useEffect(() => {
    if (!slugOk) setDetails(true)
  }, [slugOk])

  const [error, setError] = useState<{ text: string; email?: string; blogId?: string } | null>(null)
  // The post may be live even though the request failed: publishing again could post it twice.
  const [uncertain, setUncertain] = useState(unconfirmed)
  const [done, setDone] = useState<{ url: string; blog: string; social: SocialShareResult[] } | null>(null)

  // Announce the blog turning ready, since the "being set up" note just disappears.
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    if (pub && !ready && !setupFailed) setWaited(true)
  }, [pub, ready, setupFailed])

  const canPublish =
    !!pub && ready && slugOk && !share.problem && !busy && body !== null && !partnerWriting && !uncertain
  const why = !pub || !ready || uncertain
    ? null
    : !slugOk
      ? 'Fix the address first'
      : partnerWriting
        ? 'Your writing partner is still writing'
        : body === null
          ? 'Loading the draft…'
          : share.problem

  const publish = async () => {
    if (!canPublish || !pub) return
    setBusy(true)
    setError(null)
    // Use the generated hook, summary and tags if they're nearly there.
    await Promise.race([seo.current, new Promise((r) => setTimeout(r, SEO_WAIT_MS))])
    const social = share.payload()
    try {
      const result = await publishDraft(session.id, {
        slug,
        author: pub.defaultAuthor?.trim() || undefined,
        hook: value('hook') || undefined,
        excerpt: value('excerpt') || undefined,
        tags: value('tags') || undefined,
        publicationId: pub.id,
        draftVersion: version,
        ...social,
      })
      const entry = result.results[0]
      const finalSlug = entry?.slug || slug
      AnalyticsManager.track(AnalyticsEvent.PostPublished, {
        publicationId: pub.id,
        isUpdate: false,
        hasLinkedIn: !!social.publishToLinkedIn,
        hasTwitter: !!social.publishToTwitter,
        hasFeaturedImage: !!session.featuredImageUrl,
      })
      trackSocial(share, result.socialResults, pub.id)
      onPublished({ postId: entry?.postId ?? '', publicationId: pub.id, slug: finalSlug })
      if (mounted.current) setDone({ url: postUrl(pub, finalSlug), blog: pub.name, social: result.socialResults ?? [] })
    } catch (err) {
      if (err instanceof QuotaExceededError) setError({ text: err.message, email: err.upgradeEmail })
      else if (err instanceof Error && UNKNOWN_OUTCOME.test(err.message)) {
        setUncertain(true)
        onUnconfirmed()
        setError({ text: 'It may have gone live, but we couldn’t confirm it. Check the blog before trying again.', blogId: pub.id })
        AnalyticsManager.track(AnalyticsEvent.PublishFailed, { platform: 'blog', error: err.message })
      } else {
        const text = errorText(err, 'Couldn’t publish. Try again.')
        setError({ text })
        AnalyticsManager.track(AnalyticsEvent.PublishFailed, { platform: 'blog', error: text })
        // The blog may have stopped being ready: check on it.
        fetchPublication(pub.id).then(upsertPub, () => {})
      }
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const check = useRef<HTMLDivElement>(null)
  const doneLink = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (!done) return
    doneLink.current?.focus({ preventScroll: true })
    confetti(check.current, layer)
  }, [done, layer])

  if (done) {
    return (
      <div className="success">
        <div className="bigcheck" ref={check}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        </div>
        <h2 id={headingId}>It’s live</h2>
        <p>Published on {done.blog}.</p>
        <a className="live" href={done.url} target="_blank" rel="noopener noreferrer">
          <Icon name="link" small />
          <span>{done.url.replace(/^https:\/\//, '')}</span>
          <Icon name="ext" small />
        </a>
        {done.social.length > 0 && (
          <ul className="sres">
            {done.social.map((r) => (
              <li key={r.platform} className={r.success ? 'ok' : 'bad'}>
                <Icon name={r.success ? 'check' : 'x'} small /> {socialLine(r)}
              </li>
            ))}
          </ul>
        )}
        <div className="row-btns">
          <Link ref={doneLink} className="vbtn solid" to={destinations.stories()}>
            Done
          </Link>
          <button type="button" className="vbtn ghost" onClick={close}>
            Back to the story
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <Header id={headingId} title={title} heading="Publish" onClose={close} busy={busy} />
      {list === null ? (
        <div className="dest loading" aria-busy="true">
          <span className="av blank" />
          <span className="dn">
            <b>Loading your blogs…</b>
          </span>
        </div>
      ) : !list.length || !pub ? (
        <div className="startcard">
          <span className="sc">
            <b>Publish it on your own blog</b>
            <small>Pick a look and a name. It takes a minute, then this story can go out.</small>
            <button
              type="button"
              className="vbtn solid sm"
              onClick={() => {
                close()
                startBlog({ story: session.id, move: true })
              }}
            >
              Start a blog <Icon name="arrow" small className="arr" />
            </button>
          </span>
          {/* This story, already wearing three of the looks. */}
          <LookFan content={{ name: userName || 'Your blog', tagline: PLACEHOLDER_TAGLINE, titles: [title] }} />
        </div>
      ) : (
        <>
          <BlogPicker pubs={list} pub={pub} onPick={setPubId} disabled={busy} />
          {ready && waited && (
            <p className="sr" role="status">
              {pub.name} is ready.
            </p>
          )}
          {!ready && (
            <p className={`pnote${setupFailed ? ' bad' : ''}`} role="status">
              {setupFailed ? (
                <>
                  {pub.name}’s setup didn’t finish.{' '}
                  <Link to={destinations.blog(pub.id)}>Open the blog</Link> to try again.
                </>
              ) : (
                <>
                  <span className="spin" aria-hidden="true" /> {pub.name} is still being set up. You can publish as soon as
                  it’s ready.
                </>
              )}
            </p>
          )}
          {ready && session.publicationId && session.publicationId !== pub.id && (
            <p className="pnote">This moves the story to {pub.name}.</p>
          )}
          {version !== latest && (
            <p className="pnote bad" role="status">
              This publishes version {version}, which deletes{' '}
              {latest - version === 1 ? `version ${latest}` : `versions ${version + 1}–${latest}`}. To publish the newest,
              close this and open version {latest}.
            </p>
          )}
          <details className="pdet" open={details} onToggle={(e) => setDetails(e.currentTarget.open)}>
            <summary>
              Post details
              {seoLoading ? (
                // Visible while the section is closed, which it usually is.
                <span className="pgen">
                  <span className="spin" aria-hidden="true" />
                  <span className="pgen-t">Writing the hook, summary and tags…</span>
                </span>
              ) : (
                <span className="faint">
                  {blogHost(pub)}/{slug || '…'}
                </span>
              )}
            </summary>
            <div className="pfields">
              <label>
                <span>Address</span>
                <span className={`addr-in${slugOk ? '' : ' bad'}`}>
                  <span className="faint">{blogHost(pub)}/</span>
                  <input
                    value={slug}
                    disabled={busy}
                    spellCheck={false}
                    aria-invalid={!slugOk}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                  />
                </span>
                {!slugOk && <small className="bad">Use lowercase letters, numbers and single hyphens.</small>}
              </label>
              <label className={generating('hook')}>
                <span>Hook</span>
                <textarea
                  rows={2}
                  value={fields.hook}
                  disabled={busy}
                  placeholder={seoLoading ? 'Writing a hook…' : 'One line that makes people read on'}
                  onChange={(e) => setField('hook', e.target.value)}
                />
              </label>
              <label className={generating('excerpt')}>
                <span>Summary</span>
                <textarea
                  rows={3}
                  value={fields.excerpt}
                  disabled={busy}
                  placeholder={seoLoading ? 'Writing a summary…' : 'Shown in search results and link previews'}
                  onChange={(e) => setField('excerpt', e.target.value)}
                />
              </label>
              <label className={generating('tags')}>
                <span>Tags</span>
                <input
                  value={fields.tags}
                  disabled={busy}
                  placeholder={seoLoading ? 'Picking tags…' : 'writing, ai, product'}
                  onChange={(e) => setField('tags', e.target.value)}
                />
              </label>
            </div>
          </details>
          <SocialShare share={share} disabled={busy} />
          <button
            type="button"
            className={`vbtn amber pubbtn${busy ? ' going' : ''}`}
            data-autofocus
            disabled={!canPublish}
            onClick={() => void publish()}
          >
            <span className="fill" aria-hidden="true" />
            <span className="lbl">{busy ? 'Publishing…' : 'Publish now'}</span>
          </button>
          {!busy && why && <p className="why">{why}</p>}
          {!error && uncertain && (
            <p className="error-line" role="alert">
              An earlier publish may have gone live without being confirmed. Check the blog before trying again.{' '}
              <Link to={destinations.blog(pub.id)}>Open the blog</Link>
            </p>
          )}
          {error && (
            <p className="error-line" role="alert">
              {error.text}
              {error.email && (
                <>
                  {' '}
                  <a href={`mailto:${error.email}`}>Email us to upgrade</a>
                </>
              )}
              {error.blogId && (
                <>
                  {' '}
                  <Link to={destinations.blog(error.blogId)}>Open the blog</Link>
                </>
              )}
            </p>
          )}
        </>
      )}
      <ExportTiles title={title} body={body} version={version} />
    </>
  )
}

type LivePost = Awaited<ReturnType<typeof fetchCmsPost>>

/** Updating, sharing and copying out a story that is already live. */
function ShareBody({
  session,
  title,
  body,
  version,
  latest,
  changed,
  partnerWriting,
  onPublished,
  headingId,
  close,
  busy,
  setBusy,
}: BodyProps) {
  const { pubs } = useV2()
  const mounted = useMounted()
  const pub = pubs?.find((p) => p.id === session.publicationId) ?? null
  const [post, setPost] = useState<LivePost | null>(null)
  const [postFailed, setPostFailed] = useState(false)
  const postReq = useRef<Promise<LivePost | null>>(Promise.resolve(null))
  useOnce(() => {
    AnalyticsManager.track(AnalyticsEvent.PublishModalOpened, { isUpdate: true })
    postReq.current = fetchCmsPost(session.id).then(
      (p) => {
        if (mounted.current) setPost(p)
        return p
      },
      () => {
        if (mounted.current) setPostFailed(true)
        return null
      },
    )
  })
  const hook = useCallback(async () => (await postReq.current)?.hook || undefined, [])
  const share = useSocialShare(session.id, hook, title)
  const url = pub && post?.slug ? postUrl(pub, post.slug) : undefined
  const [results, setResults] = useState<SocialShareResult[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const [updated, setUpdated] = useState(false)
  const [sharing, setSharing] = useState(false)

  // The live post takes the version on screen, keeping its address, author, hook,
  // summary and tags. Only the newest version can go out: updating keeps version
  // 1 and the one published and deletes the rest, so an older one would delete
  // newer work. Updating twice is harmless, unlike publishing twice.
  const newest = version === latest
  const canUpdate = !!pub && !!post && body !== null && !partnerWriting && !busy && newest && !updated
  const updateWhy = postFailed
    ? 'Couldn’t load the live post. Close this and try again.'
    : partnerWriting && newest
      ? 'Your writing partner is still writing.'
      : null
  const update = async () => {
    if (!canUpdate || !pub || !post) return
    setBusy(true)
    setUpdating(true)
    setError(null)
    setUpdated(false)
    try {
      const result = await publishDraft(session.id, {
        slug: post.slug,
        author: post.author || undefined,
        hook: post.hook,
        excerpt: post.excerpt,
        tags: post.tags,
        publicationId: pub.id,
        draftVersion: version,
      })
      AnalyticsManager.track(AnalyticsEvent.PostPublished, {
        publicationId: pub.id,
        isUpdate: true,
        hasLinkedIn: false,
        hasTwitter: false,
        hasFeaturedImage: !!session.featuredImageUrl,
      })
      onPublished({ postId: result.results[0]?.postId ?? '', publicationId: pub.id, slug: result.results[0]?.slug || post.slug })
      if (mounted.current) setUpdated(true)
    } catch (err) {
      const text = errorText(err, 'Couldn’t update the post. Try again.')
      if (mounted.current) setError(text)
      AnalyticsManager.track(AnalyticsEvent.PublishFailed, { platform: 'blog', error: text })
    } finally {
      if (mounted.current) {
        setBusy(false)
        setUpdating(false)
      }
    }
  }

  const send = async () => {
    if (share.problem || !share.chosen.length) return
    setBusy(true)
    setSharing(true)
    setError(null)
    setResults(null)
    try {
      // No blog in the request: the server shares the post that is already live.
      const result = await publishDraft(session.id, { slug: '', ...share.payload() })
      trackSocial(share, result.socialResults, session.publicationId ?? '')
      if (mounted.current) {
        setResults(result.socialResults ?? [])
        share.reset()
      }
    } catch (err) {
      const text = errorText(err, 'Couldn’t share it. Try again.')
      setError(text)
      AnalyticsManager.track(AnalyticsEvent.PublishFailed, { platform: 'social', error: text })
    } finally {
      if (mounted.current) {
        setBusy(false)
        setSharing(false)
      }
    }
  }

  return (
    <>
      <Header id={headingId} title={title} heading={changed ? 'Update and share' : 'Share'} onClose={close} busy={busy} />
      <p className="livebar">
        <Icon name="check" small />
        <span>Live{pub ? ` on ${pub.name}` : ''}</span>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer">
            {url.replace(/^https:\/\//, '')} <Icon name="ext" small />
          </a>
        )}
      </p>
      <div className={`liveupd${updated ? ' done' : changed && newest ? ' changed' : ''}`}>
        {/* Always there, so a screen reader hears it change when the post is updated. */}
        <p role="status">
          {updated ? (
            <>
              <Icon name="check" small /> The live post now shows your latest version.
            </>
          ) : !newest ? (
            `You’re looking at version ${version}. To update the post, open the newest one, version ${latest}.`
          ) : changed ? (
            'You’ve changed it since it went live. Update the post to show these changes.'
          ) : (
            'Changed it? Edit the story or ask your writing partner, then update the live post.'
          )}
        </p>
        {newest && (
          <button
            type="button"
            className={`vbtn ${changed && !updated ? 'amber' : 'line'} sm`}
            aria-disabled={!canUpdate || undefined}
            onClick={() => void update()}
          >
            {updating ? 'Updating…' : updated ? 'Updated' : 'Update the post'}
          </button>
        )}
      </div>
      {!updated && updateWhy && <p className={`pnote${postFailed ? ' bad' : ''}`}>{updateWhy}</p>}
      <SocialShare share={share} label="Share on" disabled={busy} />
      {share.chosen.length > 0 && (
        <button
          type="button"
          className="vbtn amber pubbtn"
          disabled={!!share.problem || busy}
          onClick={() => void send()}
        >
          <span className="lbl">{sharing ? 'Sharing…' : 'Share'}</span>
        </button>
      )}
      {!busy && share.chosen.length > 0 && share.problem && <p className="why">{share.problem}</p>}
      {results && results.length > 0 && (
        <ul className="sres left" role="status">
          {results.map((r) => (
            <li key={r.platform} className={r.success ? 'ok' : 'bad'}>
              <Icon name={r.success ? 'check' : 'x'} small /> {socialLine(r)}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="error-line" role="alert">
          {error}
        </p>
      )}
      <ExportTiles title={title} body={body} url={url} version={version} />
    </>
  )
}

/**
 * Publish (pick a blog, publish now, share to LinkedIn and X) or, for a story
 * that is already live, Share. Both offer "take it elsewhere" copies.
 */
export default function PublishDialog(props: PublishDialogProps) {
  const headingId = useId()
  const [busy, setBusy] = useState(false)
  // Which kind it is is fixed at opening: publishing turns the story live mid-dialog.
  const [mode] = useState(props.live ? 'share' : 'publish')
  // So is the version: the writing partner may save a newer one behind the dialog, and
  // the writer must publish what they read. Its text is kept once it has loaded.
  const [version] = useState(props.version)
  // And whether a live story had changed: the heading stays put once it's updated.
  const [changed] = useState(props.changed)
  const [text, setText] = useState(props.body === null ? null : { title: props.title, body: props.body })
  const loaded = props.version === version && props.body !== null
  useEffect(() => {
    if (!text && loaded) setText({ title: props.title, body: props.body! })
  }, [text, loaded, props.title, props.body])
  return (
    <Dialog labelledBy={headingId} onClose={props.onClose} dismissable={!busy}>
      {(close) => {
        const body = {
          ...props,
          version,
          changed,
          title: text?.title ?? props.title,
          body: text?.body ?? null,
          headingId,
          close,
          busy,
          setBusy,
        }
        return mode === 'share' ? <ShareBody {...body} /> : <PublishBody {...body} />
      }}
    </Dialog>
  )
}
