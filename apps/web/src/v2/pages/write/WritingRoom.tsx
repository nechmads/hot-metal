import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { fetchSession, updateSession } from '@/lib/api'
import type { Session } from '@/lib/types'
import type { WriterAgentState } from '@/hooks/useWriterState'
import { Icon } from '../../icons'
import { readSplit, writeSplit } from '../../lib/split'
import { sessionStage, STAGES, STEP_NAME, type Stage } from '../../lib/stories'
import { destinations } from '../../paths'
import { Popover } from '../../shell/Popover'
import { useRefocus } from '../../shell/useRefocus'
import { useV2 } from '../../shell/V2Context'
import { ChatPane } from './ChatPane'
import { DeleteStoryDialog } from './DeleteStoryDialog'
import { DraftDoc } from './DraftDoc'
import { feedbackMessage, hasFeedback } from './feedback'
import { FeedbackTray } from './FeedbackTray'
import type { PublishedPost } from './PublishDialog'
import { SplitHandle, splitVar } from './SplitHandle'
import { useDraft } from './useDraft'
import { useFeedback } from './useFeedback'

// Loaded on first use: it brings the Markdown-to-HTML converter for "take it elsewhere".
const PublishDialog = lazy(() => import('./PublishDialog'))

/** More for this story: for now, deleting it. */
function StoryMenu({ session }: { session: Session }) {
  const navigate = useNavigate()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="ib"
        aria-label="More"
        title="More"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="Story">
          <button
            type="button"
            role="menuitem"
            className="danger"
            onClick={() => {
              setOpen(false)
              setDeleting(true)
            }}
          >
            <Icon name="trash" small /> Delete story
          </button>
        </Popover>
      )}
      {deleting && (
        <DeleteStoryDialog
          session={session}
          onDeleted={() => navigate(destinations.stories(), { replace: true })}
          onClose={() => {
            setDeleting(false)
            // The menu item that opened it is gone; go back to the menu button.
            if (anchor.current?.isConnected) anchor.current.focus({ preventScroll: true })
          }}
        />
      )}
    </>
  )
}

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
  const { toast, storyMoved } = useV2()
  const [session, setSession] = useState<Session>(initial)
  // The start-a-blog flow (open over this room) moved this story into the new
  // blog. Only a move made while the room is open counts: one from before it
  // opened is already in what it loaded, and may since have been undone.
  const seenMove = useRef(storyMoved)
  useEffect(() => {
    if (storyMoved === seenMove.current) return
    seenMove.current = storyMoved
    if (storyMoved?.sessionId === session.id)
      setSession((s) => (s.publicationId === storyMoved.publicationId ? s : { ...s, publicationId: storyMoved.publicationId }))
  }, [storyMoved, session.id])
  const [agent, setAgent] = useState<WriterAgentState | null>(null)
  const draft = useDraft(session.id)
  const hasDraft = !!draft.drafts?.length
  const feedback = useFeedback(session.id)
  const sendToChat = useRef<((text: string) => boolean) | null>(null)
  const [chatBusy, setChatBusy] = useState(true)
  // A side panel on wide screens starts open. On phones the sheet starts closed and opens by itself
  // only when there's no draft yet, since then the conversation is all there is.
  const [chatOpen, setChatOpen] = useState(() => window.innerWidth > SHEET_MAX)
  const [focusChat, setFocusChat] = useState(0)
  // The conversation's share of the width on wide screens, remembered on this device.
  const [split, setSplit] = useState(readSplit)
  const onSplit = useCallback((next: number) => {
    setSplit(next)
    writeSplit(next)
  }, [])
  const room = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const autoOpened = useRef(false)
  useEffect(() => {
    if (autoOpened.current || draft.drafts === null) return
    autoOpened.current = true
    if (draft.drafts.length === 0) setChatOpen(true)
  }, [draft.drafts])

  const published =
    sessionStage(session) === 'published' || !!agent?.cmsPostId || agent?.writingPhase === 'published'

  const [publishOpen, setPublishOpen] = useState(false)
  // Kept across openings: a publish that may have gone live must not be retried blindly.
  const [unconfirmed, setUnconfirmed] = useState(false)
  const onUnconfirmed = useCallback(() => setUnconfirmed(true), [])
  const openPublish = async () => {
    // Hand edits go out with the post, so they must be saved first.
    if (draft.editing && !(await draft.stopEditing())) {
      toast('Your edits haven’t saved yet. Try again in a moment.', 'error')
      return
    }
    setPublishOpen(true)
  }
  // A live story changed here since it went live: edited by hand, given a new
  // image, or revised by the partner into a version newer than the live one.
  // Only a save made while it's live counts, not one left over from before it
  // went live, and only to the newest version: that's the one an update sends.
  const latest = draft.drafts?.length ? draft.drafts[draft.drafts.length - 1].version : 0
  const onNewest = draft.selected === latest
  const [edited, setEdited] = useState(false)
  const lastStatus = useRef(draft.saveStatus)
  useEffect(() => {
    const was = lastStatus.current
    lastStatus.current = draft.saveStatus
    if (published && onNewest && draft.saveStatus === 'saved' && was !== 'saved') setEdited(true)
  }, [published, onNewest, draft.saveStatus])

  const { refresh } = draft
  const onPublished = useCallback(
    (post: PublishedPost) => {
      setSession((s) => ({ ...s, status: 'completed', cmsPostId: post.postId || s.cmsPostId, publicationId: post.publicationId }))
      setEdited(false)
      // Publishing keeps only version 1 and the published one: reload the list.
      void refresh()
    },
    [refresh],
  )
  const liveVersion = Math.max(0, ...(draft.drafts ?? []).filter((d) => d.is_final).map((d) => d.version))
  const changed = published && (edited || (liveVersion > 0 && latest > liveVersion))
  const shown = draft.content && draft.content.version === draft.selected ? draft.content : null

  // Feedback mode ends if the draft goes away (deleted versions after a publish) or editing starts.
  const { stop: stopFeedback } = feedback
  useEffect(() => {
    if (feedback.active && (!hasDraft || draft.editing)) stopFeedback()
  }, [feedback.active, hasDraft, draft.editing, stopFeedback])

  // The tray goes away with focus in it: the Feedback button takes it back.
  const refocus = useRefocus()
  const backToToggle = () => refocus(() => document.querySelector<HTMLElement>('.v2 .fbtoggle'))
  const leaveFeedback = () => {
    feedback.stop()
    backToToggle()
  }

  const sendFeedback = () => {
    const batch = feedback.batch
    if (!hasFeedback(batch)) return
    const notes = batch.notes.filter((n) => n.text.trim()).length
    if (!sendToChat.current?.(feedbackMessage(batch, latest))) {
      toast('Your writing partner is still replying. Send it once they’re done.', 'error')
      return
    }
    AnalyticsManager.track(AnalyticsEvent.FeedbackSent, { draftVersion: batch.version, notes, general: !!batch.general.trim() })
    feedback.clear()
    feedback.stop()
    backToToggle()
    // Show the reply as it comes in.
    setChatOpen(true)
  }
  const stage: Stage = published ? 'published' : sessionStage(session)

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
      // Published from the chat (or another tab): the session row says so too.
      if (state.cmsPostId)
        setSession((s) => (s.cmsPostId ? s : { ...s, status: 'completed', cmsPostId: state.cmsPostId }))
      if (state.currentDraftVersion > seen.current) {
        seen.current = state.currentDraftVersion
        void pull()
      } else if (state.currentDraftVersion < seen.current) {
        // Publishing removed later versions; numbers count up from here again.
        seen.current = state.currentDraftVersion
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
      if (e.key === 'Escape' && window.innerWidth <= SHEET_MAX && !document.querySelector('.v2 .pop, .v2 .scrim')) closeChat()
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
          <StoryMenu session={session} />
          {changed ? (
            <button type="button" className="vbtn amber" onClick={() => void openPublish()} disabled={!hasDraft}>
              Update<span className="hide-xs"> post</span>
            </button>
          ) : published ? (
            <button
              type="button"
              className="vbtn line"
              aria-label="Share or update"
              title="Share or update"
              onClick={() => void openPublish()}
              disabled={!hasDraft}
            >
              <Icon name="ext" small /> <span className="hide-sm">Share</span>
            </button>
          ) : (
            <button
              type="button"
              className="vbtn amber"
              disabled={!hasDraft}
              title={hasDraft ? undefined : 'Publish once there’s a draft'}
              onClick={() => void openPublish()}
            >
              Publish
            </button>
          )}
        </div>
      </header>
      {/* The conversation on the left, the draft on the right, with a divider the writer can drag. */}
      <div
        ref={room}
        className={`wbody ${chatOpen ? 'chat-open' : 'nochat'}`}
        style={{ '--split': splitVar(split) } as CSSProperties}
      >
        {/* The chat suspends once, on opening, while it loads the conversation so far. */}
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
            sendRef={sendToChat}
            onBusyChange={setChatBusy}
          />
        </Suspense>
        <SplitHandle room={room} split={split} onChange={onSplit} hidden={!chatOpen} />
        <div className="docwrap">
          <DraftDoc
            session={session}
            draft={draft}
            published={published}
            writing={!!agent?.isGenerating && agent.writingPhase === 'drafting'}
            onMoved={setSession}
            onCover={(url) => {
              setSession((s) => ({ ...s, featuredImageUrl: url }))
              if (published) setEdited(true)
            }}
            feedback={feedback}
          />
          {feedback.active && draft.selected !== null && (
            <FeedbackTray
              feedback={feedback}
              version={draft.selected}
              busy={chatBusy}
              onSend={sendFeedback}
              onLeave={leaveFeedback}
            />
          )}
        </div>
      </div>
      {publishOpen && draft.selected !== null && (
        <Suspense fallback={null}>
          <PublishDialog
            session={session}
            title={shown?.title?.trim() || session.title?.trim() || 'Untitled story'}
            body={shown?.content ?? null}
            version={draft.selected}
            latest={latest}
            live={published}
            changed={changed}
            partnerWriting={!!agent?.isGenerating}
            unconfirmed={unconfirmed}
            onUnconfirmed={onUnconfirmed}
            onPublished={onPublished}
            onClose={() => setPublishOpen(false)}
          />
        </Suspense>
      )}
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
        // Only a story the room can open counts (a deleted one shows "Couldn’t open").
        if (s.chatToken && s.status !== 'archived') AnalyticsManager.track(AnalyticsEvent.SessionOpened)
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
