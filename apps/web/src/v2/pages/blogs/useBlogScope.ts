import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import type { PublicationConfig } from '@/lib/types'
import { destinations } from '../../paths'
import { useV2 } from '../../shell/V2Context'

/**
 * A page that belongs to one blog makes that blog the scope when it opens, so a
 * shared link opens in the right blog. Picking another blog in the scope
 * switcher then goes to the same page for that blog (`pathFor`), and "All
 * blogs" goes to the blog list.
 */
export function useBlogScope(pub: PublicationConfig | null, pathFor: (publicationId: string) => string) {
  const { scope, setScope } = useV2()
  const navigate = useNavigate()
  // `waiting`: this page asked for its blog's scope and hasn't seen it yet, so
  // the old scope still showing is not the writer picking another one (an
  // effect that runs twice in development sees the old scope again).
  const synced = useRef<{ id: string; waiting: boolean } | null>(null)
  useEffect(() => {
    if (!pub) return
    if (synced.current?.id !== pub.id) {
      synced.current = { id: pub.id, waiting: scope !== pub.id }
      if (scope !== pub.id) setScope(pub.id)
      return
    }
    if (scope === pub.id) {
      synced.current.waiting = false
      return
    }
    if (synced.current.waiting) return
    navigate(scope === 'all' ? destinations.blogs() : pathFor(scope))
  }, [pub, scope, setScope, navigate, pathFor])
}
