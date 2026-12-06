import { useId, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Idea, Session } from '@/lib/types'
import { Icon, StageDot } from '../icons'
import { useStoriesData } from '../data/useStoriesData'
import { useStoryActions } from '../data/useStoryActions'
import { stagger } from '../lib/stagger'
import {
  buildStories,
  countByStage,
  groupStories,
  parseFilter,
  STAGE_NAME,
  type Stage,
  type StoryItem,
} from '../lib/stories'
import { editedAgo, relativeTime } from '../lib/time'
import { destinations, v2Path } from '../paths'
import { BlogTag } from '../shell/BlogTag'
import { BlogFilter, ScopeSwitcher } from '../shell/ScopeSwitcher'
import { Segmented, type SegmentOption } from '../shell/Segmented'
import { useV2 } from '../shell/V2Context'
import { IdeaTools } from './IdeaTools'
import { DeleteStoryDialog } from './write/DeleteStoryDialog'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function meta(item: StoryItem): string {
  if (item.kind === 'idea') return `Found ${relativeTime(item.at)}`
  const s = item.session
  switch (item.stage) {
    case 'ready':
      return `Drafted for you ${relativeTime(item.at)}`
    case 'published':
      return `Published ${relativeTime(s.updatedAt)}`
    default:
      return `${editedAgo(s.updatedAt)}${s.currentDraftVersion > 0 ? ` · Draft ${s.currentDraftVersion}` : ''}`
  }
}

function Row({
  item,
  showTag,
  busy,
  leaving,
  onWrite,
  onDismiss,
  onDelete,
}: {
  item: StoryItem
  showTag: boolean
  busy: string | null
  leaving: boolean
  onWrite: (idea: Idea) => void
  onDismiss: (idea: Idea, row: HTMLElement) => void
  onDelete: (session: Session, row: HTMLElement) => void
}) {
  const { pubs } = useV2()
  const tag = showTag && <BlogTag pub={pubs?.find((p) => p.id === item.publicationId)} />
  if (item.kind === 'session') {
    const title = item.title?.trim() || 'Untitled story'
    // The title's link covers the row; Delete sits above it.
    return (
      <div className="srow is-story">
        <StageDot stage={item.stage} />
        <span className={`t${item.title?.trim() ? '' : ' untitled'}`}>
          <Link to={destinations.story(item.id)}>{title}</Link>
        </span>
        {tag}
        <span className="m">{meta(item)}</span>
        <span className="hov">
          <button
            type="button"
            className="ib del"
            aria-label={`Delete ${title}`}
            title="Delete"
            disabled={leaving}
            onClick={(e) => onDelete(item.session, e.currentTarget.closest('.srow') as HTMLElement)}
          >
            <Icon name="trash" small />
          </button>
        </span>
        <span className="go">
          <Icon name="arrow" small />
        </span>
      </div>
    )
  }
  const starting = busy === item.id
  return (
    <div className={`srow is-idea${starting ? ' busy' : ''}`}>
      <StageDot stage="idea" />
      <span className="t">{item.title}</span>
      {tag}
      <span className="m">{meta(item)}</span>
      <span className="hov">
        <button
          type="button"
          className="vbtn line sm"
          disabled={busy !== null}
          onClick={() => onWrite(item.idea)}
        >
          {starting ? 'Starting…' : 'Write this'}
        </button>
        <button
          type="button"
          className="ib"
          aria-label={`Not for me: ${item.title}`}
          title="Not for me"
          disabled={busy !== null || leaving}
          onClick={(e) => onDismiss(item.idea, e.currentTarget.closest('.srow') as HTMLElement)}
        >
          <Icon name="x" small />
        </button>
      </span>
      {/* Keeps the meta column in line with story rows, which end in an arrow. */}
      <span className="go blank" aria-hidden="true" />
    </div>
  )
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <div className="sorts" aria-hidden="true">
        <i>H</i>
        <i>M</i>
        <i>?</i>
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      <Link className="vbtn solid" to={v2Path()} state={{ compose: true }}>
        Start one <Icon name="arrow" small className="arr" />
      </Link>
    </div>
  )
}

/** Every story in one list: ideas, drafting, ready for review and published. */
export function StoriesPage() {
  const { pubs, scope, scopedPub } = useV2()
  const { data, error, retry, removeIdea, removeIdeas, removeSession } = useStoriesData()
  const { busy, writeIdea, dismissIdea } = useStoryActions(removeIdea)
  const [params, setParams] = useSearchParams()
  const filter = parseFilter(params.get('show'))
  const [leaving, setLeaving] = useState<Set<string>>(new Set())
  const listId = useId()
  const tabId = useId()

  const items = data ? buildStories(data.sessions, data.ideas, scope) : []
  const counts = countByStage(items)
  const hasAnything = !!data && (data.sessions.some((s) => s.status !== 'archived') || data.ideas.length > 0)
  const showFilter = hasAnything && items.length > 0
  // The blog filter stays when a blog has nothing yet, so the writer can switch back.
  const showBlogFilter = hasAnything && !!pubs?.length
  // Tag rows with their blog only when that tells the writer something.
  const showTag = scope === 'all' && ((pubs?.length ?? 0) > 1 || items.some((i) => !i.publicationId))

  const options: SegmentOption<Stage | 'all'>[] = [
    { value: 'all', label: 'All', count: items.length },
    ...(['ready', 'drafting', 'idea', 'published'] as const).map((stage) => ({
      value: stage,
      label: STAGE_NAME[stage],
      count: counts[stage],
    })),
  ]
  const setFilter = (next: Stage | 'all') =>
    setParams(next === 'all' ? {} : { show: next }, { replace: true })

  const dismiss = async (idea: Idea, row: HTMLElement) => {
    if (leaving.has(idea.id)) return
    const animate = !reducedMotion()
    setLeaving((s) => new Set(s).add(idea.id))
    const ok = await dismissIdea(idea, animate ? new Promise((r) => setTimeout(r, 330)) : undefined)
    if (!ok) {
      setLeaving((s) => {
        const next = new Set(s)
        next.delete(idea.id)
        return next
      })
      row.querySelector<HTMLElement>('button')?.focus()
    }
  }

  // The story being deleted, and its row (focus goes back to it if the writer keeps it).
  const [deleting, setDeleting] = useState<{ session: Session; row: HTMLElement } | null>(null)
  const leavingRef = useRef(leaving)
  leavingRef.current = leaving
  const deleted = (id: string) => {
    leavingRef.current = new Set(leavingRef.current).add(id)
    setLeaving((s) => new Set(s).add(id))
    window.setTimeout(() => removeSession(id), reducedMotion() ? 0 : 330)
  }

  const row = (item: StoryItem) => (
    <div key={`${item.kind}:${item.id}`} className={leaving.has(item.id) ? 'leaving' : undefined}>
      <Row
        item={item}
        showTag={showTag}
        busy={busy}
        leaving={leaving.has(item.id)}
        onWrite={writeIdea}
        onDismiss={dismiss}
        onDelete={(session, el) => setDeleting({ session, row: el })}
      />
    </div>
  )

  // Clearing ideas works on the blog in scope, or on every blog.
  const ideaTools = counts.idea > 0 && (
    <IdeaTools count={counts.idea} publicationId={scopedPub?.id ?? null} onCleared={() => removeIdeas(scopedPub?.id ?? null)} />
  )

  const subtitle = !pubs?.length
    ? 'Everything you’re writing.'
    : scopedPub
      ? `Everything for ${scopedPub.name}.`
      : 'Across all your blogs.'

  let list: ReactNode = null
  if (data && !hasAnything) {
    list = <Empty title="No stories yet" body="Every story you start lives here, from first idea to published." />
  } else if (data && !items.length) {
    list = <Empty title={`Nothing for ${scopedPub?.name ?? 'this blog'} yet`} body="Start a story and it shows up here." />
  } else if (data && filter !== 'all') {
    const shown = items.filter((i) => i.stage === filter)
    list = shown.length ? (
      <>
        {filter === 'idea' && <div className="group-row only">{ideaTools}</div>}
        {shown.map(row)}
      </>
    ) : (
      <div className="empty-line">Nothing here right now.</div>
    )
  } else if (data) {
    list = groupStories(items).map((g) => (
      <section key={g.stage} aria-label={STAGE_NAME[g.stage]}>
        {g.stage === 'idea' ? (
          <div className="group-row">
            <h2 className="group-h">{STAGE_NAME[g.stage]}</h2>
            {ideaTools}
          </div>
        ) : (
          <h2 className="group-h">{STAGE_NAME[g.stage]}</h2>
        )}
        {g.items.map(row)}
      </section>
    ))
  }

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
        <span />
      </div>
      <div className="page enter">
        <div className="ph st" style={stagger(0)}>
          <div>
            <h1>Stories</h1>
            <p>{subtitle}</p>
          </div>
          <Link className="vbtn solid" to={v2Path()} state={{ compose: true }}>
            <Icon name="plus" small /> New story
          </Link>
        </div>
        {error && (
          <div className="error-line">
            Couldn’t load your stories.{' '}
            <button type="button" className="vbtn ghost sm" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {(showFilter || showBlogFilter) && (
          <div className="filters st" style={stagger(1)}>
            {showFilter && (
              <Segmented
                options={options}
                value={filter}
                onChange={setFilter}
                label="Show"
                controls={listId}
                idPrefix={tabId}
              />
            )}
            {showBlogFilter && <BlogFilter />}
          </div>
        )}
        <div
          className="list st"
          style={stagger(2)}
          id={listId}
          role={showFilter ? 'tabpanel' : undefined}
          aria-labelledby={showFilter ? `${tabId}-${filter}` : undefined}
        >
          {list}
        </div>
      </div>
      {deleting && (
        <DeleteStoryDialog
          session={deleting.session}
          onDeleted={() => deleted(deleting.session.id)}
          onClose={() => {
            const { session, row } = deleting
            setDeleting(null)
            // Kept: focus goes back to its Delete button. Deleted: to the list.
            if (row.isConnected && !leavingRef.current.has(session.id)) row.querySelector<HTMLElement>('.del')?.focus({ preventScroll: true })
          }}
        />
      )}
    </>
  )
}
