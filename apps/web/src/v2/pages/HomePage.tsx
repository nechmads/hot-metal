import { useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Idea, Session } from '@/lib/types'
import { Icon, StageDot } from '../icons'
import { useStoriesData, type StoriesData } from '../data/useStoriesData'
import { useStoryActions } from '../data/useStoryActions'
import { stagger } from '../lib/stagger'
import { sessionStage } from '../lib/stories'
import { editedAgo, relativeTime, upcomingAt } from '../lib/time'
import { destinations } from '../paths'
import { AccountButton } from '../shell/AccountButton'
import { BlogTag } from '../shell/BlogTag'
import { BlogAvatar, ScopeSwitcher } from '../shell/ScopeSwitcher'
import { useV2 } from '../shell/V2Context'
import { BlogMock } from '../looks/BlogMock'
import { blogContent, blogStatus } from './blogs/blogData'
import { StartBlogLink } from './blogs/useStartBlog'
import { SetupChecklist } from './SetupChecklist'
import { Composer } from './Composer'

function greeting(now = new Date()) {
  const hour = now.getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

/**
 * Up to two stories that need the writer: Autopilot drafts ready for review
 * first, then the most recently edited stories in progress.
 */
function Waiting({ sessions, showTags, start }: { sessions: Session[]; showTags: boolean; start: number }) {
  const { pubs } = useV2()
  if (!sessions.length) return null
  const anyReady = sessions.some((s) => sessionStage(s) === 'ready')
  return (
    <>
      <div className="sec st" style={stagger(start)}>
        <h2>Waiting for you</h2>
        <Link to={destinations.stories(anyReady ? 'ready' : undefined)}>
          All stories <Icon name="arrow" small />
        </Link>
      </div>
      <div className={`waiting${sessions.length === 1 ? ' one' : ''}`}>
        {sessions.map((s, n) => {
          const ready = sessionStage(s) === 'ready'
          const drafted = s.currentDraftVersion > 0
          const title = s.title?.trim() || 'Untitled story'
          return (
            <Link
              key={s.id}
              to={destinations.story(s.id)}
              className={`card lift wcard st${n > 0 ? ' small' : ''}${ready ? ' ready' : ''}`}
              style={stagger(start + 1 + n)}
            >
              <div className="wtop">
                <span className="badge">
                  <StageDot stage={ready ? 'ready' : 'drafting'} />
                  {ready ? 'Ready for review' : 'In progress'}
                </span>
                {showTags && <BlogTag pub={pubs?.find((p) => p.id === s.publicationId)} />}
              </div>
              <h3>{title}</h3>
              <div className="mini-steps" title="Questions · Research · Draft · Polish">
                <i className="on" />
                {drafted ? <i className="on" /> : <i className="now" />}
                {drafted ? <i className={ready ? 'on' : 'now'} /> : <i />}
                {ready ? <i className="now" /> : <i />}
              </div>
              <span className="meta">
                {ready ? `Drafted for you ${relativeTime(s.readyAt!)}` : editedAgo(s.updatedAt)}
                {drafted ? ` · Draft ${s.currentDraftVersion}` : ''}
              </span>
              <div className="acts">
                <span className={`vbtn sm ${ready ? 'solid' : 'line'}`}>
                  {ready ? 'Review' : 'Continue'} <Icon name="arrow" small className="arr" />
                </span>
              </div>
            </Link>
          )
        })}
      </div>
    </>
  )
}

function IdeasEmpty() {
  const { pubs, scopedPub } = useV2()
  if (scopedPub) {
    if (scopedPub.scoutEnabled) {
      return (
        <div className="empty-line">
          That’s everything for now.
          {scopedPub.nextScoutAt ? ` Autopilot looks again ${upcomingAt(scopedPub.nextScoutAt)}.` : ''}
        </div>
      )
    }
    return (
      <div className="empty-line">
        No ideas waiting. <Link to={destinations.autopilot(scopedPub.id)}>Turn on Autopilot</Link> to get some
        every morning.
      </div>
    )
  }
  if (pubs?.some((p) => p.scoutEnabled)) return <div className="empty-line">That’s everything for now.</div>
  return (
    <div className="empty-line">
      No ideas waiting. Turn on Autopilot in a <Link to={destinations.blogs()}>blog</Link> to get some every morning.
    </div>
  )
}

function Ideas({
  ideas,
  showTags,
  start,
  busy,
  onWrite,
  onDismiss,
}: {
  ideas: Idea[]
  showTags: boolean
  start: number
  busy: string | null
  onWrite: (idea: Idea) => void
  onDismiss: (idea: Idea) => Promise<boolean>
}) {
  const { pubs } = useV2()
  const [leaving, setLeaving] = useState<string | null>(null)
  const dismiss = async (idea: Idea) => {
    setLeaving(idea.id)
    // On success the idea is gone from the list; either way the other cards come back to life.
    await onDismiss(idea)
    setLeaving(null)
  }
  return (
    <div className="ideas st" style={stagger(start)} id="v2-ideas">
      {ideas.length === 0 ? (
        <IdeasEmpty />
      ) : (
        ideas.slice(0, 6).map((idea) => (
          <div key={idea.id} className={`card lift idea${leaving === idea.id ? ' leaving' : ''}`}>
            <span className="lbl">
              <span>
                <Icon name="spark" small /> Idea
              </span>
              {showTags && <BlogTag pub={pubs?.find((p) => p.id === idea.publicationId)} />}
            </span>
            {/* The title's link covers the card and opens the idea's notes on Stories. */}
            <h4>
              <Link to={destinations.idea(idea.id)}>{idea.title}</Link>
            </h4>
            <div className="acts">
              <button type="button" className="vbtn line sm" disabled={busy !== null} onClick={() => onWrite(idea)}>
                {busy === idea.id ? 'Starting…' : 'Write this'} <Icon name="arrow" small className="arr" />
              </button>
              <button
                type="button"
                className="ib"
                aria-label={`Not for me: ${idea.title}`}
                title="Not for me"
                disabled={busy !== null || leaving !== null}
                onClick={() => dismiss(idea)}
              >
                <Icon name="x" small />
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  )
}

function Blogs({ data, start }: { data: StoriesData; start: number }) {
  const { pubs, setScope } = useV2()
  if (!pubs?.length) return null
  return (
    <>
      <div className="sec st" style={stagger(start)}>
        <h2>Your blogs</h2>
        <StartBlogLink>
          <Icon name="plus" small /> New blog
        </StartBlogLink>
      </div>
      <div className="blogs st" style={stagger(start + 1)}>
        {pubs.map((pub) => (
          <button
            key={pub.id}
            type="button"
            className="bcard"
            onClick={() => {
              setScope(pub.id)
              window.scrollTo({ top: 0 })
            }}
          >
            <span className="bthumb">
              <BlogMock look={pub.templateId} content={blogContent(pub, data.sessions)} />
            </span>
            <span className="bmeta">
              <BlogAvatar pub={pub} small />
              <span className="bt">
                <b>{pub.name}</b>
                <small>{blogStatus(pub, data).text}</small>
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  )
}

export function HomePage() {
  const { pubs, pubsError, reloadPubs, scope } = useV2()
  const { data, error, retry, removeIdea } = useStoriesData()
  const { busy, startFromTopic, writeIdea, dismissIdea } = useStoryActions(removeIdea)
  const ideasRef = useRef<HTMLDivElement>(null)
  const hasPubs = !!pubs?.length
  const showTags = scope === 'all' && hasPubs

  const inScope = <T extends { publicationId: string | null }>(item: T) =>
    scope === 'all' || item.publicationId === scope
  const open = (data?.sessions ?? []).filter((s) => inScope(s) && sessionStage(s) !== 'published')
  const ready = open.filter((s) => sessionStage(s) === 'ready').sort((a, b) => b.readyAt! - a.readyAt!)
  const drafting = open.filter((s) => sessionStage(s) === 'drafting').sort((a, b) => b.updatedAt - a.updatedAt)
  const waiting = [...ready, ...drafting].slice(0, 2)
  const ideas = (data?.ideas ?? []).filter(inScope)
  const writeFirst = () => {
    const box = document.getElementById('v2-composer')
    box?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    box?.focus({ preventScroll: true })
  }
  // A leaving idea animates out before the list drops it.
  const dismiss = (idea: Idea) =>
    dismissIdea(
      idea,
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ? undefined : new Promise((r) => setTimeout(r, 330)),
    )

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
        <span className="top-sm">
          <Link className="classic-sm" to={destinations.settings()}>
            <Icon name="sliders" small /> Settings
          </Link>
          <AccountButton />
        </span>
      </div>
      <div className="page enter">
        <div className="narrow">
          <div className="hello st" style={stagger(0)}>
            <div className="kicker">{data && !data.sessions.length ? 'Welcome to Hot Metal' : greeting()}</div>
            <h1>What do you want to write about?</h1>
          </div>
          <Composer
            starting={busy === 'composer'}
            disabled={busy !== null}
            onStart={startFromTopic}
            onIdeas={() => ideasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />

          {(error || pubsError) && (
            <div className="error-line">
              Couldn’t load everything here.{' '}
              <button
                type="button"
                className="vbtn ghost sm"
                onClick={() => {
                  if (pubsError) reloadPubs()
                  if (error) retry()
                }}
              >
                Try again
              </button>
            </div>
          )}

          {data && (
            <>
              <Waiting sessions={waiting} showTags={showTags} start={3} />
              <SetupChecklist data={data} start={5} onWrite={writeFirst} />
              {hasPubs && (
                <>
                  <div className="sec st" style={stagger(6)} ref={ideasRef}>
                    <h2>Ideas for you</h2>
                    {ideas.length > 6 && (
                      <Link to={destinations.stories('idea')}>
                        All {ideas.length} ideas <Icon name="arrow" small />
                      </Link>
                    )}
                  </div>
                  <Ideas
                    ideas={ideas}
                    showTags={showTags}
                    start={7}
                    busy={busy}
                    onWrite={writeIdea}
                    onDismiss={dismiss}
                  />
                </>
              )}
              {scope === 'all' && <Blogs data={data} start={8} />}
            </>
          )}
        </div>
      </div>
    </>
  )
}
