import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { fetchStyles } from '@/lib/api'
import { userStore$ } from '@/stores/user-store'
import type { StoriesData } from '../data/useStoriesData'
import { Icon } from '../icons'
import { PLACEHOLDER_TAGLINE } from '../looks/BlogMock'
import { LookFan } from '../looks/LookFan'
import { stagger } from '../lib/stagger'
import { sessionStage } from '../lib/stories'
import { destinations } from '../paths'
import { useV2 } from '../shell/V2Context'
import { storyTitles } from './blogs/blogData'
import { useStartBlog } from './blogs/useStartBlog'

const RING = 2 * Math.PI * 16
const hiddenKey = (userId: string) => `hotmetal:v2:setup-hidden:${userId}`

function readHidden(userId: string) {
  try {
    return localStorage.getItem(hiddenKey(userId)) === '1'
  } catch {
    return false
  }
}

/** True once the writer has a voice of their own: a default, or one they made. */
function useHasVoice(): boolean | null {
  const user = useValue(userStore$.user)
  const hasDefault = !!user?.defaultStyleId
  const [own, setOwn] = useState<boolean | null>(null)
  useEffect(() => {
    if (hasDefault) return
    let cancelled = false
    fetchStyles().then(
      (styles) => !cancelled && setOwn(styles.some((s) => !s.isPrebuilt)),
      () => !cancelled && setOwn(false),
    )
    return () => {
      cancelled = true
    }
  }, [hasDefault])
  return hasDefault ? true : own
}

interface Step {
  key: string
  done: boolean
  title: string
  detail: string
  optional?: boolean
  extra?: ReactNode
  /** A page to open, or something to do here. */
  to?: string
  onClick?: () => void
}

/**
 * "A few things to try" for a writer who is just starting: write a story,
 * teach it your voice, start a blog, get ideas every morning. Every step is
 * worked out from what the writer has, so nothing is stored but "Hide".
 * It stays until each step is done or the writer has a blog with a story on it.
 */
export function SetupChecklist({ data, start, onWrite }: { data: StoriesData; start: number; onWrite: () => void }) {
  const { pubs, userId, scopedPub } = useV2()
  const user = useValue(userStore$.user)
  const startBlog = useStartBlog()
  const voice = useHasVoice()
  const [hidden, setHidden] = useState(() => readHidden(userId))
  // The ring fills from empty once it's on screen.
  const known = pubs !== null && voice !== null
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    if (!known) return
    const frame = window.requestAnimationFrame(() => setDrawn(true))
    return () => window.cancelAnimationFrame(frame)
  }, [known])

  if (pubs === null || voice === null || hidden) return null
  const hasBlog = pubs.length > 0
  const published = data.sessions.some((s) => sessionStage(s) === 'published')
  const autopilotBlog = scopedPub ?? pubs[0]
  const steps: Step[] = [
    {
      key: 'write',
      done: data.sessions.length > 0,
      title: 'Write your first story',
      detail: 'Type a topic above. That’s it.',
      onClick: onWrite,
    },
    {
      key: 'voice',
      done: voice,
      title: 'Teach it your voice',
      detail: 'Paste your blog and drafts sound like you.',
      to: destinations.voice(),
    },
    {
      key: 'blog',
      done: hasBlog,
      title: 'Start your blog',
      detail: 'Pick a look and a name. Ready in a minute.',
      optional: true,
      extra: !hasBlog && (
        <LookFan
          content={{ name: user?.name?.trim() || 'Your blog', tagline: PLACEHOLDER_TAGLINE, titles: storyTitles(data.sessions) }}
        />
      ),
      onClick: () => startBlog(),
    },
    {
      key: 'autopilot',
      done: pubs.some((p) => p.scoutEnabled),
      title: 'Get ideas every morning',
      detail: hasBlog ? 'Pick topics, get suggestions.' : 'Comes with your blog.',
      optional: true,
      ...(autopilotBlog ? { to: destinations.autopilot(autopilotBlog.id) } : { onClick: () => startBlog() }),
    },
  ]
  const done = steps.filter((s) => s.done).length
  if (done === steps.length || (hasBlog && published)) return null

  const hide = () => {
    setHidden(true)
    AnalyticsManager.track(AnalyticsEvent.ChecklistDismissed, { publicationId: autopilotBlog?.id ?? '', completedSteps: done })
    try {
      localStorage.setItem(hiddenKey(userId), '1')
    } catch {
      // Private mode: hidden until the next visit.
    }
  }

  return (
    <>
      <div className="card setup st" style={stagger(start)}>
        <div className="setup-h">
          <svg className="ring" viewBox="0 0 40 40" aria-hidden="true">
            <circle className="bg" cx="20" cy="20" r="16" />
            <circle
              className="fg"
              cx="20"
              cy="20"
              r="16"
              strokeDasharray={RING}
              strokeDashoffset={drawn ? RING * (1 - done / steps.length) : RING}
            />
          </svg>
          <div className="grow">
            <b>A few things to try</b>
            <span>
              {done} of {steps.length} done
            </span>
          </div>
          <button type="button" className="vbtn ghost sm" onClick={hide}>
            Hide
          </button>
        </div>
        <ul className="steps">
          {steps.map((s) => {
            const inner = (
              <>
                <span className="tick">
                  <Icon name="check" small />
                </span>
                <span className="stxt">
                  <b>
                    {s.done && <span className="sr">Done: </span>}
                    {s.title}
                    {s.optional && <span className="opt">Optional</span>}
                  </b>
                  <small>{s.detail}</small>
                </span>
                {s.extra}
                <Icon name="arrow" small className="arr" />
              </>
            )
            return (
              <li key={s.key} className={s.done ? 'done' : undefined}>
                {s.to ? (
                  <Link className="stp" to={s.to}>
                    {inner}
                  </Link>
                ) : (
                  <button type="button" className="stp" onClick={s.onClick}>
                    {inner}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <div className="aside-note st" style={stagger(start + 1)}>
        <Icon name="copy" small />
        <span>Only here to write? Every story copies out as Markdown, HTML or a LinkedIn post.</span>
      </div>
    </>
  )
}
