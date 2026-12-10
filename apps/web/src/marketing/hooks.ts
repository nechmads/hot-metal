/**
 * Small browser hooks shared by the marketing pages.
 *
 * These pages are pre-rendered with renderToString (no window, no Clerk), and
 * the client then replaces that DOM with createRoot rather than hydrating it.
 * So a hook may read the browser during a client render (there is no hydration
 * to mismatch), but never on the server: every browser access is guarded.
 */
import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react'
import { useUser } from '@clerk/react'

export const IS_CLIENT = typeof window !== 'undefined'

/** Joins class names, skipping falsy ones. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/** A hero piece's place in the staggered rise (`.rise` reads `--i`). */
export function rise(i: number): CSSProperties {
  return { '--i': i } as CSSProperties
}

// ── Reduced motion ───────────────────────────────────────────────────

const RM_QUERY = '(prefers-reduced-motion: reduce)'

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(RM_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

/** True when the visitor asked for less motion. Always false on the server. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(RM_QUERY).matches,
    () => false,
  )
}

// ── Auth ─────────────────────────────────────────────────────────────

/**
 * Signed-in state that is safe outside ClerkProvider (the pre-render has none):
 * there the hook throws and we treat the visitor as signed out. Whether the
 * provider exists never changes during a render tree's life, so the hook order
 * stays stable.
 */
export function useIsSignedIn(): boolean {
  try {
    const { isSignedIn } = useUser()
    return !!isSignedIn
  } catch {
    return false
  }
}

// ── In view ──────────────────────────────────────────────────────────

/** Tracks whether an element is in view (both ways). True without IntersectionObserver. */
export function useInView(ref: RefObject<Element | null>, threshold: number): boolean {
  const [inView, setInView] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (!('IntersectionObserver' in window)) {
      setInView(true)
      return
    }
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) setInView(e.isIntersecting)
    }, { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, threshold])
  return inView
}

// ── First paint from pre-rendered HTML ───────────────────────────────

/*
 * When a page load starts from pre-rendered marketing HTML, that static DOM is
 * already on screen (its hero has already risen) when the client render
 * replaces it. Read before createRoot runs: this module is evaluated while
 * client.tsx's imports load, before its body renders into #app.
 */
let prerenderedPaint = IS_CLIENT && document.querySelector('#app .mk') !== null

/** Whether the first marketing mount of this page load replaces pre-rendered HTML. */
export function isPrerenderedPaint(): boolean {
  return prerenderedPaint
}

/** Later mounts (client-side navigation) play their entrance motion normally. */
export function endPrerenderedPaint(): void {
  prerenderedPaint = false
}

export const MarketingContext = createContext<{ prerendered: boolean }>({ prerendered: false })

/**
 * Reveal on scroll, as an enhancement: returns true once the element has come
 * into view. Content is never hidden without JS; `.mk-js .rv` only hides it once
 * the client renders. On a pre-rendered first paint, whatever is already on
 * screen stays shown (no fade-out and back in).
 */
export function useReveal(ref: RefObject<Element | null>): boolean {
  const { prerendered } = useContext(MarketingContext)
  const [shown, setShown] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (!('IntersectionObserver' in window)) {
      setShown(true)
      return
    }
    if (prerendered) {
      const r = el.getBoundingClientRect()
      if (r.top < window.innerHeight && r.bottom > 0) {
        setShown(true)
        return
      }
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setShown(true)
        io.disconnect()
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, prerendered])
  return shown
}
