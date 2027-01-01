import { useEffect, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'

export const prefersLessMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Changes the page with things gliding to their new places, where the browser can and the visitor wants it. */
export function glide(change: () => void): void {
  if (!('startViewTransition' in document) || prefersLessMotion()) change()
  else document.startViewTransition(() => flushSync(change))
}

/** Kept in this browser. Reading or writing can be refused (private windows), and then it just isn't kept. */
export const keep = {
  get<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(`council:${key}`) ?? 'null') as T | null
    } catch {
      return null
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(`council:${key}`, JSON.stringify(value))
    } catch {
      /* not kept */
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(`council:${key}`)
    } catch {
      /* wasn't kept */
    }
  },
}

/** As in styles.css: from here down the notes are below the email instead of beside it. */
const ONE_COLUMN = '(max-width: 860px)'

/** Shows other notes from their beginning: the top of the page, or the notes themselves where they are below the email. */
export function showFromTop(notes: RefObject<HTMLElement | null>, change: () => void): void {
  flushSync(change)
  // What was clicked can be among the notes that are gone.
  if (document.activeElement === document.body) notes.current?.focus({ preventScroll: true })
  notes.current?.scrollTo(0, 0)
  // Not smoothly: the browser cancels that when the page gets shorter under it.
  if (window.matchMedia(ONE_COLUMN).matches) notes.current?.scrollIntoView({ block: 'start' })
  else window.scrollTo(0, 0)
}

const TITLE = 'Cold Email Council'

/** What the tab says, so that someone who went elsewhere sees when the result is in. */
export function useTitle(title: string): void {
  useEffect(() => {
    document.title = title === '' ? TITLE : `${title} · ${TITLE}`
  }, [title])
}

/** For screen readers: when the page becomes another one, and nothing in it has the focus, its headline gets it. */
export function useHeadline(page: string | undefined): void {
  useEffect(() => {
    if (page !== undefined && (document.activeElement === null || document.activeElement === document.body)) document.querySelector('h1')?.focus({ preventScroll: true })
  }, [page])
}

/** "Copied" for a moment after copying. */
export function useCopy(): { copied: string | null; copy: (text: string, what: string) => void } {
  const [copied, setCopied] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    copied,
    copy: (text, what) =>
      void navigator.clipboard.writeText(text).then(
        () => {
          setCopied(what)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => setCopied(null), 1_800)
        },
        () => setCopied(null),
      ),
  }
}

export function useSeconds(since: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000)
    return () => clearInterval(timer)
  }, [])
  return Math.max(0, Math.round((now - since) / 1_000))
}
