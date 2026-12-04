import { useRef } from 'react'
import { Link } from 'react-router'
import type { Idea, PublicationConfig, Session } from '@/lib/types'
import { Icon, StageDot } from '../icons'
import { useHomeData, type HomeData } from '../data/useHomeData'
import { stagger } from '../lib/stagger'
import { editedAgo, upcomingAt } from '../lib/time'
import { destinations, v2Path } from '../paths'
import { BlogAvatar, ScopeSwitcher } from '../shell/ScopeSwitcher'
import { useV2 } from '../shell/V2Context'
import { Composer } from './Composer'

function greeting(now = new Date()) {
  const hour = now.getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

function BlogTag({ pub }: { pub: PublicationConfig | undefined }) {
  const { colorOf } = useV2()
  return pub ? (
    <span className="ptag">
      <i style={{ background: colorOf(pub.id) }} />
      {pub.name}
    </span>
  ) : (
    <span className="ptag none">
      <i />
      No blog
    </span>
  )
}

/**
 * Stories in progress, most recently edited first. A "Ready for review" card
 * joins these once Autopilot drafts are marked ready (G2, Phase 2).
 */
function Waiting({ sessions, showTags, start }: { sessions: Session[]; showTags: boolean; start: number }) {
  const { pubs } = useV2()
  if (!sessions.length) return null
  return (
    <>
      <div className="sec st" style={stagger(start)}>
        <h2>Waiting for you</h2>
        <Link to={v2Path('/stories')}>
          All stories <Icon name="arrow" small />
        </Link>
      </div>
      <div className={`waiting${sessions.length === 1 ? ' one' : ''}`}>
        {sessions.map((s, n) => {
          const drafted = s.currentDraftVersion > 0
          const title = s.title?.trim() || 'Untitled story'
          return (
            <Link
              key={s.id}
              to={destinations.story(s.id)}
              className={`card lift wcard st${n > 0 ? ' small' : ''}`}
              style={stagger(start + 1 + n)}
            >
              <div className="wtop">
                <span className="badge">
                  <StageDot stage="drafting" />
                  In progress
                </span>
                {showTags && <BlogTag pub={pubs?.find((p) => p.id === s.publicationId)} />}
              </div>
              <h3>{title}</h3>
              <div className="mini-steps" title="Questions · Research · Draft · Polish">
                <i className="on" />
                {drafted ? <i className="on" /> : <i className="now" />}
                {drafted ? <i className="now" /> : <i />}
                <i />
              </div>
              <span className="meta">
                {editedAgo(s.updatedAt)}
                {drafted ? ` · Draft ${s.currentDraftVersion}` : ''}
              </span>
              <div className="acts">
                <span className="vbtn line sm">
                  Continue <Icon name="arrow" small className="arr" />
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
        No ideas waiting. <Link to={`/publications/${scopedPub.id}/settings`}>Turn on Autopilot</Link> to get some
        every morning.
      </div>
    )
  }
  if (pubs?.some((p) => p.scoutEnabled)) return <div className="empty-line">That’s everything for now.</div>
  return (
    <div className="empty-line">
      No ideas waiting. Turn on Autopilot in a <Link to={v2Path('/blogs')}>blog</Link> to get some every morning.
    </div>
  )
}

function Ideas({ ideas, showTags, start }: { ideas: Idea[]; showTags: boolean; start: number }) {
  const { pubs } = useV2()
  return (
    <div className="ideas st" style={stagger(start)} id="v2-ideas">
      {ideas.length === 0 ? (
        <IdeasEmpty />
      ) : (
        ideas.slice(0, 6).map((idea) => (
          <div key={idea.id} className="card lift idea">
            <span className="lbl">
              <span>
                <Icon name="spark" small /> Idea
              </span>
              {showTags && <BlogTag pub={pubs?.find((p) => p.id === idea.publicationId)} />}
            </span>
            <h4>{idea.title}</h4>
            <div className="acts">
              <Link className="vbtn line sm" to={destinations.idea(idea.id)}>
                Write this <Icon name="arrow" small className="arr" />
              </Link>
            </div>
          </div>
        ))
      )}
    </div>
  )
}

function blogStatus(pub: PublicationConfig, data: HomeData) {
  const drafting = data.sessions.filter((s) => s.publicationId === pub.id && s.status === 'active').length
  const ideas = data.ideas.filter((i) => i.publicationId === pub.id).length
  const parts = [drafting ? `${drafting} drafting` : '', ideas ? `${ideas} idea${ideas === 1 ? '' : 's'}` : '']
  const text = parts.filter(Boolean).join(' · ')
  return text || (pub.scoutEnabled ? 'Autopilot on' : 'All caught up')
}

function Blogs({ data, start }: { data: HomeData; start: number }) {
  const { pubs, setScope, colorOf } = useV2()
  if (!pubs?.length) return null
  return (
    <>
      <div className="sec st" style={stagger(start)}>
        <h2>Your blogs</h2>
        <Link to={destinations.newBlog()}>
          <Icon name="plus" small /> New blog
        </Link>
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
              <span className="plate" aria-hidden="true">
                <i className="pl-bar" style={{ background: colorOf(pub.id) }} />
                <span className="pl-name">{pub.name}</span>
                <span className="pl-lines">
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            </span>
            <span className="bmeta">
              <BlogAvatar pub={pub} small />
              <span className="bt">
                <b>{pub.name}</b>
                <small>{blogStatus(pub, data)}</small>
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
  const { data, error, retry } = useHomeData(pubs, pubsError)
  const ideasRef = useRef<HTMLDivElement>(null)
  const hasPubs = !!pubs?.length
  const showTags = scope === 'all' && hasPubs

  const inScope = <T extends { publicationId: string | null }>(item: T) =>
    scope === 'all' || item.publicationId === scope
  const waiting = (data?.sessions ?? [])
    .filter((s) => s.status === 'active' && inScope(s))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 2)
  const ideas = (data?.ideas ?? []).filter(inScope)

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
        <Link className="classic-sm" to="/dashboard">
          <Icon name="left" small /> Classic
        </Link>
      </div>
      <div className="page enter">
        <div className="narrow">
          <div className="hello st" style={stagger(0)}>
            <div className="kicker">{greeting()}</div>
            <h1>What do you want to write about?</h1>
          </div>
          <Composer onIdeas={() => ideasRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />

          {(error || pubsError) && (
            <div className="error-line">
              Couldn’t load everything here.{' '}
              <button
                type="button"
                className="vbtn ghost sm"
                onClick={() => (pubsError ? reloadPubs() : retry())}
              >
                Try again
              </button>
            </div>
          )}

          {data && (
            <>
              <Waiting sessions={waiting} showTags={showTags} start={3} />
              {hasPubs && (
                <>
                  <div className="sec st" style={stagger(6)} ref={ideasRef}>
                    <h2>Ideas for you</h2>
                  </div>
                  <Ideas ideas={ideas} showTags={showTags} start={7} />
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
