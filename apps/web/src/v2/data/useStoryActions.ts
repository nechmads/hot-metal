import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { createSession, promoteIdea, updateIdeaStatus } from '@/lib/api'
import type { Idea } from '@/lib/types'
import { errorText } from '../lib/errors'
import { topicTitle } from '../lib/stories'
import { destinations } from '../paths'
import { useV2 } from '../shell/V2Context'

/** Router state the writing room reads once: the writer's first message. */
export interface RoomState {
  firstMessage?: string
}

/**
 * Starting and dismissing stories, shared by Home and Stories. `busy` is the
 * id of what is starting ('composer' or an idea id), so only that control
 * shows progress and a double click can't start two stories.
 */
export function useStoryActions(onIdeaGone?: (id: string) => void) {
  const navigate = useNavigate()
  const { toast } = useV2()
  const [busy, setBusy] = useState<string | null>(null)
  const busyRef = useRef(false)

  const run = useCallback(async (key: string, work: () => Promise<void>) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(key)
    try {
      await work()
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }, [])

  /** A new story about `topic`, on a blog or none; the topic becomes the first message. */
  const startFromTopic = useCallback(
    (topic: string, publicationId: string | null) =>
      run('composer', async () => {
        const text = topic.trim()
        if (!text) return
        try {
          const session = await createSession({
            title: topicTitle(text),
            ...(publicationId ? { publicationId } : {}),
          })
          AnalyticsManager.track(AnalyticsEvent.SessionCreated, { publicationId: publicationId ?? '', source: 'composer' })
          navigate(destinations.story(session.id), { state: { firstMessage: text } satisfies RoomState })
        } catch (err) {
          toast(errorText(err, 'Couldn’t start the story. Try again.'), 'error')
        }
      }),
    [run, navigate, toast],
  )

  /** Turn an idea into a story; the writing room opens the conversation from its research. */
  const writeIdea = useCallback(
    (idea: Idea) =>
      run(idea.id, async () => {
        try {
          const session = await promoteIdea(idea.id)
          AnalyticsManager.track(AnalyticsEvent.IdeaPromoted, { publicationId: idea.publicationId })
          onIdeaGone?.(idea.id)
          navigate(destinations.story(session.id))
        } catch (err) {
          toast(errorText(err, 'Couldn’t start this idea. Try again.'), 'error')
        }
      }),
    [run, navigate, toast, onIdeaGone],
  )

  /**
   * Dismiss an idea; resolves false if it failed. `leaving` runs alongside
   * the request so the caller can animate the row out.
   */
  const dismissIdea = useCallback(
    async (idea: Idea, leaving?: Promise<unknown>): Promise<boolean> => {
      try {
        await Promise.all([updateIdeaStatus(idea.id, 'dismissed'), leaving])
      } catch {
        toast('Couldn’t dismiss the idea. Try again.', 'error')
        return false
      }
      AnalyticsManager.track(AnalyticsEvent.IdeaDismissed, { publicationId: idea.publicationId })
      onIdeaGone?.(idea.id)
      toast('Idea dismissed.')
      return true
    },
    [toast, onIdeaGone],
  )

  return { busy, startFromTopic, writeIdea, dismissIdea }
}
