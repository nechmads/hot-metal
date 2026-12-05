import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { fetchPublications } from '@/lib/api'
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

  useEffect(() => {
    let cancelled = false
    setPubsError(false)
    setPubs(null)
    fetchPublications()
      .then((list) => {
        if (cancelled) return
        setPubs(list)
        setScopeState(readScope(userId, list.map((p) => p.id)))
      })
      .catch(() => {
        // Stay "unknown" (null), never "no blogs": a failed load must not tell a
        // writer who has blogs to start one.
        if (!cancelled) setPubsError(true)
      })
    return () => {
      cancelled = true
    }
  }, [userId, attempt])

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

  const colors = useMemo(() => assignBlogColors(pubs ?? []), [pubs])
  const [layer, setLayer] = useState<HTMLDivElement | null>(null)

  const value = useMemo<V2State>(
    () => ({
      userId,
      pubs,
      pubsError,
      reloadPubs: () => setAttempt((n) => n + 1),
      scope,
      setScope,
      scopedPub: scope === 'all' ? null : (pubs?.find((p) => p.id === scope) ?? null),
      toast,
      colorOf: (id: string) => colors.get(id) ?? FALLBACK_BLOG_COLOR,
      layer,
    }),
    [userId, pubs, pubsError, scope, setScope, toast, colors, layer],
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
