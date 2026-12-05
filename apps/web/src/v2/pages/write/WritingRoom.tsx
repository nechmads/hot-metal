import { Fragment, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { fetchSession, updateSession } from '@/lib/api'
import type { Session } from '@/lib/types'
import type { WriterAgentState } from '@/hooks/useWriterState'
import { Icon } from '../../icons'
import { sessionStage, STAGES, STEP_NAME, type Stage } from '../../lib/stories'
import { destinations } from '../../paths'
import { useV2 } from '../../shell/V2Context'
import { ChatPane } from './ChatPane'
import { DraftDoc } from './DraftDoc'
import { useDraft } from './useDraft'

/** Below this width the conversation is a bottom sheet instead of a side panel. */
const SHEET_MAX = 900

function Stepper({ stage }: { stage: Stage }) {
  const at = STAGES.indexOf(stage)
  return (
    <div className="stepper">
      <span className="sr">Stage: {STEP_NAME[stage]}</span>
      {STAGES.map((s, i) => (
        <Fragment key={s}>
          {i > 0 && <span className={`bar${i <= at ? ' past' : ''}`} aria-hidden="true" />}
          <span
            className={`s${i < at ? ' past' : i === at ? ' now' : ''}${i === at && s === 'published' ? ' pubd' : ''}`}
            aria-hidden="true"
          >
            <i />
            <span>{STEP_NAME[s]}</span>
          </span>
        </Fragment>
      ))}
    </div>
  )
}

function Room({ initial }: { initial: Session & { chatToken: string } }) {
  const { toast } = useV2()
  const [session, setSession] = useState<Session>(initial)
  const [agent, setAgent] = useState<WriterAgentState | null>(null)
  const draft = useDraft(session.id)
  const hasDraft = !!draft.drafts?.length
  // A side panel on wide screens starts open. On phones the sheet starts closed and opens by itself
  // only when there's no draft yet, since then the conversation is all there is.
  const [chatOpen, setChatOpen] = useState(() => window.innerWidth > SHEET_MAX)
  const [focusChat, setFocusChat] = useState(0)
  const toggle = useRef<HTMLButtonElement>(null)
  const autoOpened = useRef(false)
  useEffect(() => {
    if (autoOpened.current || draft.drafts === null) return
    autoOpened.current = true
    if (draft.drafts.length === 0) setChatOpen(true)
  }, [draft.drafts])

  const published =
    sessionStage(session) === 'published' || !!agent?.cmsPostId || agent?.writingPhase === 'published'
  const stage: Stage = published ? 'published' : sessionStage(session)

  const { refresh } = draft
  const pull = useCallback(async () => {
    const notice = await refresh()
    if (!notice) return
    toast(
      notice.saved
        ? `Your writing partner saved a new version. Your edits are in version ${notice.editedVersion}.`
        : `Your writing partner saved a new version. Your last edits to version ${notice.editedVersion} haven’t saved yet.`,
      notice.saved ? 'ok' : 'error',
    )
  }, [refresh, toast])

  const seen = useRef(initial.currentDraftVersion)
  const onStateUpdate = useCallback(
    (state: WriterAgentState) => {
      setAgent(state)
      if (state.currentDraftVersion > seen.current) {
        seen.current = state.currentDraftVersion
        void pull()
      }
    },
    [pull],
  )

  // Focus goes back to the toggle, since the closed panel can't hold it.
  const closeChat = useCallback(() => {
    setChatOpen(false)
    toggle.current?.focus()
  }, [])
  const toggleChat = () => {
    if (chatOpen) return closeChat()
    setChatOpen(true)
    // On phones the sheet covers the story: go straight to the message box.
    if (window.innerWidth <= SHEET_MAX) setFocusChat((n) => n + 1)
  }

  // Escape closes the sheet on phones.
  useEffect(() => {
    if (!chatOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth <= SHEET_MAX && !document.querySelector('.v2 .pop')) closeChat()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [chatOpen, closeChat])

  return (
    <div className="write">
      <header className="wbar">
        <Link className="back" to={destinations.stories()}>
          <Icon name="left" />
          <span>Stories</span>
        </Link>
        <Stepper stage={stage} />
        <div className="wact">
          <button
            ref={toggle}
            type="button"
            className="ib"
            aria-pressed={chatOpen}
            aria-label="Conversation"
            title="Writing partner"
            onClick={toggleChat}
          >
            <Icon name="chat" />
          </button>
          {!published &&
            (hasDraft ? (
              <Link className="vbtn amber" to={destinations.publishStory(session.id)} title="Opens the classic editor to publish">
                Publish
              </Link>
            ) : (
              <button type="button" className="vbtn amber" disabled title="Publish once there’s a draft">
                Publish
              </button>
            ))}
        </div>
      </header>
      <div className={`wbody ${chatOpen ? 'chat-open' : 'nochat'}`}>
        <div className="docwrap">
          <DraftDoc
            session={session}
            draft={draft}
            published={published}
            writing={!!agent?.isGenerating && agent.writingPhase === 'drafting'}
            onMoved={setSession}
          />
        </div>
        {/* The agent hooks suspend while the connection is set up. */}
        <Suspense
          fallback={
            <aside className="chat" aria-label="Writing partner" aria-busy="true" inert={!chatOpen}>
              <div className="chat-h">Writing partner</div>
              <div className="msgs">
                <div className="chat-empty">Connecting…</div>
              </div>
            </aside>
          }
        >
          <ChatPane
            session={session}
            chatToken={initial.chatToken}
            open={chatOpen}
            focusRequest={focusChat}
            onClose={closeChat}
            phase={agent?.writingPhase}
            hasDraft={hasDraft}
            draftCount={draft.drafts?.length ?? null}
            onStateUpdate={onStateUpdate}
            onTurnDone={pull}
          />
        </Suspense>
      </div>
    </div>
  )
}

/**
 * The writing room (/stories/:id): the draft, the blog it's for, and the
 * conversation with the writing partner. Opening a draft that Autopilot wrote
 * marks it reviewed.
 */
export function WritingRoom() {
  const { id } = useParams<{ id: string }>()
  const [session, setSession] = useState<Session | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setSession(null)
    setFailed(false)
    fetchSession(id).then(
      (s) => {
        if (cancelled) return
        setSession(s)
        // Best-effort: the next chat turn clears it too.
        if (s.readyAt != null) updateSession(s.id, { readyAt: null }).catch(() => {})
      },
      () => {
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [id])

  if (failed || (session && (!session.chatToken || session.status === 'archived'))) {
    return (
      <div className="page enter">
        <div className="soon st">
          <h1>Couldn’t open this story</h1>
          <p>It may have been deleted, or the connection dropped.</p>
          <div className="row-btns">
            <button type="button" className="vbtn line" onClick={() => window.location.reload()}>
              Try again
            </button>
            <Link className="vbtn solid" to={destinations.stories()}>
              Back to Stories <Icon name="arrow" small className="arr" />
            </Link>
          </div>
        </div>
      </div>
    )
  }
  if (!session?.chatToken) return <div className="loading">Opening your story…</div>
  return <Room key={session.id} initial={session as Session & { chatToken: string }} />
}
