import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MutableRefObject } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { UIMessage } from 'ai'
import { useValue } from '@legendapp/state/react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { userStore$ } from '@/stores/user-store'
import { MemoizedMarkdown } from '@/components/memoized-markdown'
import { useWriterChat } from '@/hooks/useWriterChat'
import type { WriterAgentState } from '@/hooks/useWriterState'
import type { Session } from '@/lib/types'
import { Icon } from '../../icons'
import { parseFeedbackMessage, type ParsedFeedback } from './feedback'
import { liveReplyId, toolLine } from './tool-line'
import type { RoomState } from '../../data/useStoryActions'
import { TalkPanel } from './TalkPanel'
import { useTalk } from './useTalk'

const CRAFT = ['Questions', 'Research', 'Draft', 'Polish'] as const

/** Which craft step the partner is on, from the agent's writing phase. */
function craftStep(phase: WriterAgentState['writingPhase'] | undefined, hasDraft: boolean): number {
  switch (phase) {
    case 'interviewing':
      return 0
    case 'researching':
      return 1
    case 'drafting':
      return 2
    case 'revising':
    case 'publishing':
    case 'published':
      return 3
    default:
      return hasDraft ? 3 : 0
  }
}

function ToolLine({ name, state, live, output }: { name: string; state: string; live: boolean; output?: unknown }) {
  const { text, tone } = toolLine(name, state, live, output)
  return (
    <div className={`tool ${tone}`}>
      {tone === 'running' ? <span className="spin" aria-hidden="true" /> : <Icon name={tone === 'done' ? 'check' : 'x'} small />}
      {text}
    </div>
  )
}

function textOf(message: UIMessage): string {
  return message.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('')
}

/** Feedback sent from feedback mode, shown as the notes rather than the raw message. */
function FeedbackCard({ feedback }: { feedback: ParsedFeedback }) {
  const count = feedback.notes.length
  return (
    <div className="msg me fbmsg">
      <div className="fbmsg-h">
        <Icon name="comment" small />
        Feedback on version {feedback.version}
        {count > 0 && (
          <span className="faint">
            {' '}
            · {count} note{count === 1 ? '' : 's'}
          </span>
        )}
      </div>
      {count > 0 && (
        <ol>
          {feedback.notes.map((n, i) => (
            <li key={i}>
              <q title={n.where}>{n.quote}</q>
              <span>{n.text}</span>
            </li>
          ))}
        </ol>
      )}
      {feedback.general && <p className="fbmsg-g">{feedback.general}</p>}
    </div>
  )
}

function Message({ message, streaming }: { message: UIMessage; streaming: boolean }) {
  if (message.role === 'user') {
    const text = textOf(message)
    const feedback = parseFeedbackMessage(text)
    return feedback ? <FeedbackCard feedback={feedback} /> : <div className="msg me">{text}</div>
  }
  return (
    <>
      {message.parts.map((part, i) => {
        if (part.type === 'text') {
          if (!part.text.trim()) return null
          return (
            <div key={i} className="msg them">
              <MemoizedMarkdown content={part.text} id={`v2-${message.id}-${i}`} isAnimating={streaming} />
            </div>
          )
        }
        if (part.type === 'dynamic-tool' || part.type.startsWith('tool-')) {
          const tool = part as { type: string; toolName?: string; toolCallId: string; state: string; output?: unknown }
          const name = tool.toolName ?? part.type.replace(/^tool-/, '')
          return <ToolLine key={tool.toolCallId} name={name} state={tool.state} live={streaming} output={tool.output} />
        }
        return null
      })}
    </>
  )
}

/** The message the room sends for a story started from an Autopilot idea. */
export function ideaOpener(title: string | null): string {
  return `Let’s write ${title ? `“${title}”` : 'this idea'}. Start from the research on it, and outline the main points before you draft.`
}

interface ChatPaneProps {
  session: Session
  chatToken: string
  open: boolean
  /** Changes when the room wants the message box focused (opening the sheet on a phone). */
  focusRequest: number
  onClose: () => void
  phase: WriterAgentState['writingPhase'] | undefined
  hasDraft: boolean
  /** null until the draft list has loaded. */
  draftCount: number | null
  onStateUpdate: (state: WriterAgentState) => void
  /** A turn finished: the partner may have saved or changed something. */
  onTurnDone: () => void
  /**
   * Filled with a way for the room to send a message (feedback from the
   * draft). It returns false when a message can't go now.
   */
  sendRef: MutableRefObject<((text: string) => boolean) | null>
  /** Whether a message can go now (no reply running, not talking). */
  onBusyChange: (busy: boolean) => void
}

/**
 * The writing partner: the story's conversation over the existing WebSocket
 * chat (useWriterChat). It stays mounted while hidden so the connection and
 * any running turn survive closing the panel.
 */
export function ChatPane({
  session,
  chatToken,
  open,
  focusRequest,
  onClose,
  phase,
  hasDraft,
  draftCount,
  onStateUpdate,
  onTurnDone,
  sendRef,
  onBusyChange,
}: ChatPaneProps) {
  const talk = useTalk(session.id, hasDraft)
  const { messages, status, isServerStreaming, isRecovering, error, sendMessage, stop } = useWriterChat({
    sessionId: session.id,
    chatToken,
    onStateUpdate,
    onMessage: talk.onAgentMessage,
  })
  const location = useLocation()
  const navigate = useNavigate()
  const user = useValue(userStore$.user)
  const talking = talk.status !== 'idle'
  const [draft, setDraft] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const stuck = useRef(true)
  const opened = useRef(false)
  const pending = status === 'submitted' || status === 'streaming'
  // The reply whose turn is still going, wherever it started: its unfinished steps are running, not stopped.
  const liveId = liveReplyId(messages, { status, serverStreaming: isServerStreaming, recovering: isRecovering })

  // Open the conversation once: with the composer's topic, or from the idea's research.
  // Autopilot and the Agents API also leave research on the story but write the
  // draft without a conversation, so the idea opener waits until we know there's
  // no draft: an empty chat beside a draft is one to review, not to start.
  const firstMessage = (location.state as RoomState | null)?.firstMessage
  const startsFromIdea = !!session.seedContext && draftCount === 0
  useEffect(() => {
    if (opened.current || status !== 'ready' || messages.length > 0) return
    const text = firstMessage ?? (startsFromIdea ? ideaOpener(session.title) : null)
    if (!text) return
    opened.current = true
    sendMessage({ text })
    // A reload must not send the topic again.
    if (firstMessage) navigate(location.pathname, { replace: true, state: null })
  }, [status, messages.length, firstMessage, startsFromIdea, session.title, sendMessage, navigate, location.pathname])

  const turnDone = useRef(onTurnDone)
  turnDone.current = onTurnDone
  const was = useRef(status)
  useEffect(() => {
    if ((was.current === 'submitted' || was.current === 'streaming') && status === 'ready') turnDone.current()
    was.current = status
  }, [status])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const onScroll = () => {
      stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && stuck.current) el.scrollTop = el.scrollHeight
  }, [messages, pending])

  useEffect(() => {
    if (focusRequest) input.current?.focus({ preventScroll: true })
  }, [focusRequest])

  const resize = () => {
    const el = input.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }

  const send = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault()
      const text = draft.trim()
      if (!text || pending) return
      stuck.current = true
      sendMessage({ text })
      AnalyticsManager.track(AnalyticsEvent.ChatMessageSent, { messageLength: text.length })
      setDraft('')
      requestAnimationFrame(resize)
    },
    [draft, pending, sendMessage],
  )

  // The room sends feedback through the same conversation, once nothing else is running.
  const busy = pending || isServerStreaming || isRecovering || talking
  useEffect(() => {
    sendRef.current = (text: string) => {
      if (busy) return false
      stuck.current = true
      sendMessage({ text })
      return true
    }
    return () => {
      sendRef.current = null
    }
  }, [busy, sendMessage, sendRef])
  useEffect(() => onBusyChange(busy), [busy, onBusyChange])

  const halt = () => {
    stop()
    AnalyticsManager.track(AnalyticsEvent.ChatGenerationStopped)
  }

  // Dots until the partner's reply shows something.
  const last = messages[messages.length - 1]
  const typing =
    pending &&
    !(
      last?.role === 'assistant' &&
      last.parts.some((p) => (p.type === 'text' && p.text.trim()) || p.type === 'dynamic-tool' || p.type.startsWith('tool-'))
    )

  const step = craftStep(phase, hasDraft)
  // Talk plans the first draft, then the changes to each one; it waits while a turn runs.
  // With an empty box the mic takes the send button's place.
  const canTalk = !!user?.talk && draftCount !== null && !pending && !isServerStreaming
  const showMic = canTalk && !draft.trim()

  return (
    <aside className="chat" aria-label="Writing partner" inert={!open}>
      <div className="chat-h">
        Writing partner
        <button type="button" className="ib" onClick={onClose} aria-label="Close the conversation">
          <Icon name="x" small />
        </button>
      </div>
      <div className="craft" aria-label={`Now: ${CRAFT[step]}`}>
        {CRAFT.map((name, i) => (
          <span key={name} className={i < step ? 'past' : i === step ? 'on' : undefined}>
            {i < step && <Icon name="check" small />}
            {name}
          </span>
        ))}
      </div>
      {talking && <TalkPanel talk={talk} revising={hasDraft} />}
      <div className="msgs" ref={scroller} hidden={talking}>
        {talk.error && (
          <div className="chat-err" role="alert">
            {talk.error}
          </div>
        )}
        {messages.length === 0 && !pending && !firstMessage && !startsFromIdea && draftCount !== null && (
          <div className="chat-empty">
            {draftCount > 0
              ? 'Ask for any change to this draft here.'
              : 'Tell me what this story is about. I’ll ask a few questions, look things up, then draft it with you.'}
          </div>
        )}
        {messages.map((m) => (
          <Message key={m.id} message={m} streaming={m.id === liveId} />
        ))}
        {typing && (
          <div className="typing" role="status" aria-label="Your writing partner is replying">
            <i />
            <i />
            <i />
          </div>
        )}
        {error && <div className="chat-err">{error.message || 'Something went wrong. Try sending that again.'}</div>}
      </div>
      <form className="cin" onSubmit={send} hidden={talking}>
        <label className="sr" htmlFor={`v2-chat-${session.id}`}>
          Message your writing partner
        </label>
        <textarea
          id={`v2-chat-${session.id}`}
          ref={input}
          rows={1}
          value={draft}
          placeholder={hasDraft ? 'Ask for a change…' : 'Reply…'}
          onChange={(e) => {
            setDraft(e.target.value)
            resize()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e)
          }}
        />
        {pending ? (
          <button type="button" className="send ready stop" onClick={halt} aria-label="Stop">
            <Icon name="stop" small />
          </button>
        ) : showMic ? (
          <button
            type="button"
            className="send talk-start"
            onClick={() => {
              talk.dismissError()
              void talk.start()
            }}
            aria-label="Talk it through"
            title="Talk it through"
          >
            <Icon name="mic" small />
          </button>
        ) : (
          <button type="submit" className={`send${draft.trim() ? ' ready' : ''}`} aria-label="Send">
            <Icon name="up" small />
          </button>
        )}
      </form>
    </aside>
  )
}
