import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { fetchPublication, fetchPublications } from '@/lib/api'
import type { PublicationConfig } from '@/lib/types'
import { assignBlogColors, FALLBACK_BLOG_COLOR } from '../lib/blog-color'
import { readScope, writeScope, type Scope } from '../lib/scope'
import { Icon } from '../icons'

interface V2State {
  userId: string
  /** The user's blogs; null while loading or when the load failed (see pubsError). */
  pubs: PublicationConfig[] | null
  pubsError: boolean
  reloadPubs: () => void
  /** Add a blog, or replace it with a fresher copy, without reloading the list. */
  upsertPub: (pub: PublicationConfig) => void
  /**
   * Keep checking a blog that is still being set up, updating it in `pubs`
   * until it is ready or failed. With `announce`, a toast says how it ended
   * (for a writer who closed the start-a-blog flow before it finished).
   */
  watchSetup: (publicationId: string, announce?: boolean) => void
  /**
   * The last story moved to another blog from outside the writing room (the
   * start-a-blog flow), so an open room can show its new blog.
   */
  storyMoved: { sessionId: string; publicationId: string } | null
  noteStoryMoved: (sessionId: string, publicationId: string) => void
  scope: Scope
  setScope: (scope: Scope) => void
  /** The blog the scope points at, or null for "All blogs". */
  scopedPub: PublicationConfig | null
  /** A short message at the bottom of the screen; 'error' for things that failed. */
  toast: (message: string, tone?: 'ok' | 'error') => void
  /** A blog's colour: distinct among this user's blogs, stable over time. */
  colorOf: (publicationId: string) => string
  /**
   * Where popovers render: inside the `.v2` root (so the scoped styles apply)
   * but outside the page, so no animated or transformed ancestor can trap a
   * fixed-position menu or paint over it.
   */
  layer: HTMLElement | null
}

const V2Context = createContext<V2State | null>(null)

/** How often a blog being set up is checked. */
const SETUP_POLL_MS = 4000

export function useV2(): V2State {
  const value = useContext(V2Context)
  if (!value) throw new Error('useV2 must be used inside <V2Provider>')
  return value
}

export function V2Provider({ userId, children }: { userId: string; children: ReactNode }) {
  const [pubs, setPubs] = useState<PublicationConfig[] | null>(null)
  const [pubsError, setPubsError] = useState(false)
  const [scope, setScopeState] = useState<Scope>('all')
  const [attempt, setAttempt] = useState(0)

  const upsertPub = useCallback((pub: PublicationConfig) => {
    // The single-blog endpoint adds its topics; the list doesn't carry them.
    // A new blog goes first, as the server lists newest first.
    const { topics: _topics, ...rest } = pub
    setPubs((list) =>
      list === null ? list : list.some((p) => p.id === rest.id) ? list.map((p) => (p.id === rest.id ? { ...p, ...rest } : p)) : [rest, ...list],
    )
  }, [])

  // Blogs being set up, and whether to announce how each one ends.
  const watching = useRef(new Map<string, boolean>())
  const disposed = useRef(false)
  useEffect(() => {
    disposed.current = false
    return () => {
      disposed.current = true
    }
  }, [])
  const toastRef = useRef<(message: string, tone?: 'ok' | 'error') => void>(() => {})
  const watchSetup = useCallback(
    (id: string, announce = false) => {
      const known = watching.current.has(id)
      watching.current.set(id, announce || (watching.current.get(id) ?? false))
      if (known) return
      const tick = async () => {
        if (disposed.current || !watching.current.has(id)) return
        try {
          const pub = await fetchPublication(id)
          if (disposed.current) return
          upsertPub(pub)
          if (pub.cmsProvisioningStatus !== 'provisioning') {
            const tell = watching.current.get(id)
            watching.current.delete(id)
            if (tell)
              toastRef.current(
                pub.cmsProvisioningStatus === 'failed'
                  ? `${pub.name}’s setup didn’t finish. Open the blog to try again.`
                  : `${pub.name} is live`,
                pub.cmsProvisioningStatus === 'failed' ? 'error' : 'ok',
              )
            return
          }
        } catch {
          // A failed check just waits for the next one.
        }
        window.setTimeout(() => void tick(), SETUP_POLL_MS)
      }
      window.setTimeout(() => void tick(), SETUP_POLL_MS)
    },
    [upsertPub],
  )

  useEffect(() => {
    let cancelled = false
    setPubsError(false)
    setPubs(null)
    fetchPublications()
      .then((list) => {
        if (cancelled) return
        setPubs(list)
        setScopeState(readScope(userId, list.map((p) => p.id)))
        // Blogs still being set up update by themselves wherever they're shown.
        for (const p of list) if (p.cmsProvisioningStatus === 'provisioning') watchSetup(p.id)
      })
      .catch(() => {
        // Stay "unknown" (null), never "no blogs": a failed load must not tell a
        // writer who has blogs to start one.
        if (!cancelled) setPubsError(true)
      })
    return () => {
      cancelled = true
    }
  }, [userId, attempt, watchSetup])

  const setScope = useCallback(
    (next: Scope) => {
      setScopeState(next)
      writeScope(userId, next)
    },
    [userId],
  )

  const [toastState, setToastState] = useState<{
    id: number
    message: string
    tone: 'ok' | 'error'
    leaving: boolean
  } | null>(null)
  const timers = useRef<number[]>([])
  const toast = useCallback((message: string, tone: 'ok' | 'error' = 'ok') => {
    timers.current.forEach(clearTimeout)
    const id = Date.now()
    setToastState({ id, message, tone, leaving: false })
    // Errors stay up longer: they usually say what to do next.
    const shown = tone === 'error' ? 5000 : 2600
    timers.current = [
      window.setTimeout(() => setToastState((t) => (t?.id === id ? { ...t, leaving: true } : t)), shown),
      window.setTimeout(() => setToastState((t) => (t?.id === id ? null : t)), shown + 300),
    ]
  }, [])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    toastRef.current = toast
  }, [toast])

  const colors = useMemo(() => assignBlogColors(pubs ?? []), [pubs])
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)
  const [storyMoved, setStoryMoved] = useState<V2State['storyMoved']>(null)
  const noteStoryMoved = useCallback(
    (sessionId: string, publicationId: string) => setStoryMoved({ sessionId, publicationId }),
    [],
  )

  const value = useMemo<V2State>(
    () => ({
      userId,
      pubs,
      pubsError,
      reloadPubs: () => setAttempt((n) => n + 1),
      upsertPub,
      watchSetup,
      storyMoved,
      noteStoryMoved,
      scope,
      setScope,
      scopedPub: scope === 'all' ? null : (pubs?.find((p) => p.id === scope) ?? null),
      toast,
      colorOf: (id: string) => colors.get(id) ?? FALLBACK_BLOG_COLOR,
      layer,
    }),
    [userId, pubs, pubsError, upsertPub, watchSetup, storyMoved, noteStoryMoved, scope, setScope, toast, colors, layer],
  )

  return (
    <V2Context.Provider value={value}>
      {children}
      {/* A live region that is always mounted, so screen readers announce each toast. */}
      <div className="sr" role="status" aria-live="polite">
        {toastState?.tone === 'ok' ? toastState.message : ''}
      </div>
      <div className="sr" role="alert">
        {toastState?.tone === 'error' ? toastState.message : ''}
      </div>
      {toastState && (
        <div key={toastState.id} className={`toast${toastState.leaving ? ' out' : ''}`} aria-hidden="true">
          <span className={toastState.tone}>
            <Icon name={toastState.tone === 'error' ? 'x' : 'check'} small />
          </span>
          {toastState.message}
        </div>
      )}
      <div className="v2-layer" ref={setLayer} />
    </V2Context.Provider>
  )
}
