import type { TalkSource, TalkStep } from '@/lib/talk-activity'
import { hostOf } from '@/lib/talk-activity'
import { Icon, type IconName } from '../../icons'
import { toolLine } from './tool-line'
import type { useTalk } from './useTalk'

type Talk = ReturnType<typeof useTalk>

const STEP_ICON: Record<string, IconName> = {
  search_web: 'search',
  search_news: 'news',
  crawl_url: 'page',
  ask_question: 'spark',
  research_topic: 'layers',
  get_current_draft: 'notes',
  get_draft: 'notes',
  list_drafts: 'notes',
}

/** Chips shown before the rest fold into "+N". */
const SHOWN_SOURCES = 6

function clockText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** What the partner is doing right now, in two or three words. */
function statusLabel(talk: Talk, thinking: boolean, running: TalkStep | undefined): string {
  switch (talk.status) {
    case 'connecting':
      return 'Connecting…'
    case 'ending':
      return 'Wrapping up…'
    case 'idle':
      return ''
  }
  if (thinking) return running ? toolLine(running.tool, 'input-available', true).text : 'Thinking it over…'
  return talk.muted ? 'Muted' : 'Listening'
}

function Step({ step }: { step: TalkStep }) {
  const { text } = toolLine(step.tool, step.state === 'done' ? 'output-available' : step.state === 'failed' ? 'output-error' : 'input-available', true)
  return (
    <li className={`talk-step ${step.state}`}>
      <span className="talk-step-ic">
        <Icon name={STEP_ICON[step.tool] ?? 'globe'} small />
      </span>
      <span className="talk-step-tx">
        {text.replace(/…$/, '')}
        {step.detail && <em>{step.detail}</em>}
      </span>
      <span className="talk-step-st" aria-hidden="true">
        {step.state === 'running' ? <i className="spin" /> : step.state === 'done' ? <Icon name="check" small /> : <Icon name="x" small />}
      </span>
    </li>
  )
}

/** The lookup in progress: each search, page and question as it starts and finishes. */
function Trail({ steps }: { steps: TalkStep[] }) {
  const deep = steps.some((s) => s.tool === 'research_topic' && s.state === 'running')
  return (
    // Not a live region: the status line above already says each step aloud.
    <div className="talk-trail">
      <span className="talk-trail-bar" aria-hidden="true" />
      <ol>
        {steps.map((step) => (
          <Step key={step.id} step={step} />
        ))}
      </ol>
      {deep && <p className="talk-trail-note">Deeper research takes about a minute.</p>}
    </div>
  )
}

function Sources({ sources }: { sources: TalkSource[] }) {
  const shown = sources.slice(-SHOWN_SOURCES)
  const more = sources.length - shown.length
  return (
    <div className="talk-found" aria-label={`${sources.length} sources found`}>
      {shown.map((source) => {
        const host = hostOf(source.url) ?? source.url
        return (
          <a key={source.url} className="talk-src" href={source.url} target="_blank" rel="noopener noreferrer" title={source.title ?? source.url}>
            <b aria-hidden="true">{host.charAt(0).toUpperCase()}</b>
            <span>{host}</span>
          </a>
        )
      })}
      {more > 0 && <span className="talk-src more">+{more}</span>}
    </div>
  )
}

/**
 * The live call, in place of the message list. A drop of molten metal that
 * glows with the partner's voice and ripples with yours; while the partner
 * looks something up, sparks circle it and the trail below shows each search
 * and page as it happens; what it finds collects as chips. Then the two ways
 * out: back to typing, or on to the first draft (with a draft, `revising`, on
 * to the changes).
 */
export function TalkPanel({ talk, revising }: { talk: Talk; revising: boolean }) {
  const { status, captions, lookingUp, muted, research } = talk
  const live = status === 'live'
  const thinking = live && (lookingUp || research.busy)
  const running = [...research.steps].reverse().find((s) => s.state === 'running')
  const label = statusLabel(talk, thinking, running)
  const orbState = [status, thinking ? 'thinking' : '', muted ? 'muted' : ''].filter(Boolean).join(' ')

  return (
    <div
      className="talk"
      role="region"
      aria-label="Talking with your writing partner"
      ref={(el) => {
        talk.levels.current = el
      }}
    >
      <div className="talk-stage">
        <div className={`talk-orb ${orbState}`} aria-hidden="true">
          <span className="talk-ring" />
          <span className="talk-ring late" />
          <i />
          <span className="talk-orbit">
            <b />
            <b />
            <b />
          </span>
        </div>
        <div className="talk-statusrow">
          <div className="talk-status" role="status">
            {live && !thinking && !muted && <span className="talk-live" aria-hidden="true" />}
            {label}
          </div>
          {/* Beside the status region, not in it, so a screen reader isn't read every tick. */}
          {talk.secondsLeft !== null && live && (
            <span className="talk-left" title="Calls on your plan have a time limit">
              · {clockText(talk.secondsLeft)} left
            </span>
          )}
        </div>
      </div>

      {talk.audioBlocked && (
        <button type="button" className="vbtn line sm talk-unblock" onClick={talk.resumeAudio}>
          <Icon name="wave" small />
          Tap to hear your partner
        </button>
      )}
      {talk.error && (
        <p className="talk-err" role="alert">
          {talk.error}
        </p>
      )}

      <div className="talk-captions" aria-live="off">
        {captions.partner && <p className="them">{captions.partner}</p>}
        {captions.you && <p className="you">{captions.you}</p>}
      </div>

      {/* Until a tool starts, the circling sparks and the label say it's thinking. */}
      {thinking && research.steps.length > 0 && <Trail steps={research.steps} />}
      {research.sources.length > 0 && <Sources sources={research.sources} />}

      <div className="talk-actions">
        <button
          type="button"
          className={`ib talk-mute${muted ? ' on' : ''}`}
          onClick={talk.toggleMute}
          disabled={!live}
          aria-pressed={muted}
          aria-label={muted ? 'Unmute' : 'Mute'}
          title={muted ? 'Unmute' : 'Mute'}
        >
          <Icon name={muted ? 'micOff' : 'mic'} small />
        </button>
        <button type="button" className="vbtn ghost sm" onClick={() => void talk.end(false)} disabled={status === 'ending'}>
          Back to typing
        </button>
        <button type="button" className="vbtn solid sm talk-write" onClick={() => void talk.end(true)} disabled={!live}>
          <Icon name="pen" small />
          {revising ? 'Make the changes' : 'Write the draft'}
        </button>
      </div>
    </div>
  )
}
