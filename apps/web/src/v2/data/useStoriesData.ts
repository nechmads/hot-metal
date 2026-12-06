import { useCallback, useEffect, useState } from 'react'
import { fetchAllIdeas, fetchSessions } from '@/lib/api'
import type { Idea, Session } from '@/lib/types'

export interface StoriesData {
  sessions: Session[]
  /** New (not yet reviewed) ideas across every blog, newest first. */
  ideas: Idea[]
}

/**
 * Every story and new idea, for all blogs at once; pages filter by scope on
 * the client so switching scope is instant. Home and Stories both use it.
 */
export function useStoriesData() {
  const [data, setData] = useState<StoriesData | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setError(false)
    Promise.all([fetchSessions(), fetchAllIdeas('new')])
      .then(([sessions, ideas]) => {
        if (!cancelled) setData({ sessions, ideas })
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  /** Drop an idea the writer dismissed or started, without a reload. */
  const removeIdea = useCallback(
    (id: string) => setData((d) => (d ? { ...d, ideas: d.ideas.filter((i) => i.id !== id) } : d)),
    [],
  )
  /** Drop every idea for one blog (or all of them), after clearing them out. */
  const removeIdeas = useCallback(
    (publicationId: string | null) =>
      setData((d) => (d ? { ...d, ideas: publicationId ? d.ideas.filter((i) => i.publicationId !== publicationId) : [] } : d)),
    [],
  )
  /** Drop a story the writer deleted, without a reload. */
  const removeSession = useCallback(
    (id: string) => setData((d) => (d ? { ...d, sessions: d.sessions.filter((s) => s.id !== id) } : d)),
    [],
  )
  return { data, error, retry, removeIdea, removeIdeas, removeSession }
}
