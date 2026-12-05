import { useCallback, useLayoutEffect, useRef } from 'react'
import { QuotaExceededError, updatePublication } from '@/lib/api'
import type { PublicationConfig } from '@/lib/types'
import { errorText } from '../../lib/errors'
import { useV2 } from '../../shell/V2Context'

export type PubChanges = Parameters<typeof updatePublication>[1]

/**
 * Saves changes to one blog. Each change shows at once (`upsertPub`) and is
 * saved in order, one request at a time, so the server ends where the page
 * does. A failed save puts back what the server last confirmed, and changes
 * queued behind it (made on top of it) are dropped.
 *
 * Use it in a component keyed by the blog's ID, so nothing carries over to
 * another blog.
 */
export function usePubSave(pub: PublicationConfig | null) {
  const { upsertPub, toast } = useV2()
  const shown = useRef(pub)
  useLayoutEffect(() => {
    shown.current = pub
  }, [pub])
  const confirmed = useRef<PublicationConfig | null>(null)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const pending = useRef(0)
  const round = useRef(0)

  /** Resolves true once saved, false if it failed or was dropped. */
  const save = useCallback(
    (changes: PubChanges, success?: string): Promise<boolean> => {
      const current = shown.current
      if (!current) return Promise.resolve(false)
      if (pending.current === 0) confirmed.current = current
      pending.current += 1
      const next = { ...current, ...changes } as PublicationConfig
      shown.current = next
      upsertPub(next)
      const mine = round.current
      const done = queue.current.then(async () => {
        try {
          if (mine !== round.current) return false
          const saved = await updatePublication(current.id, changes)
          confirmed.current = saved
          if (success) toast(success)
          return true
        } catch (err) {
          round.current += 1
          if (confirmed.current) upsertPub(confirmed.current)
          toast(
            err instanceof QuotaExceededError
              ? `${err.message}. Write to ${err.upgradeEmail} to get more.`
              : errorText(err, 'Couldn’t save that. Try again.'),
            'error',
          )
          return false
        } finally {
          pending.current -= 1
          // Settled: show exactly what the server has.
          if (pending.current === 0 && confirmed.current) upsertPub(confirmed.current)
        }
      })
      queue.current = done
      return done
    },
    [upsertPub, toast],
  )

  /** What the server last confirmed (what a failed save went back to). */
  const lastConfirmed = useCallback(() => confirmed.current ?? shown.current, [])

  return { save, lastConfirmed }
}
