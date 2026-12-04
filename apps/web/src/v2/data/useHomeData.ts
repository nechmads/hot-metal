import { useCallback, useEffect, useState } from 'react'
import { fetchIdeas, fetchSessions } from '@/lib/api'
import type { Idea, PublicationConfig, Session } from '@/lib/types'

export interface HomeData {
  sessions: Session[]
  /** New (not yet reviewed) ideas across every blog, newest first. */
  ideas: Idea[]
}

/**
 * Loads what Home shows, for every blog at once; the page filters by scope on
 * the client so switching scope is instant. Ideas are fetched per blog for now:
 * the cross-blog ideas endpoint (G3) arrives in Phase 2.
 */
export function useHomeData(pubs: PublicationConfig[] | null, pubsFailed: boolean) {
  const [data, setData] = useState<HomeData | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Wait for the blog list; if it failed, still load the stories.
    if (pubs === null && !pubsFailed) return
    let cancelled = false
    setError(false)
    Promise.all([fetchSessions(), Promise.all((pubs ?? []).map((p) => fetchIdeas(p.id, 'new')))])
      .then(([sessions, ideaLists]) => {
        if (cancelled) return
        const ideas = ideaLists.flat().sort((a, b) => b.createdAt - a.createdAt)
        setData({ sessions, ideas })
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [pubs, pubsFailed, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { data, error, retry }
}
