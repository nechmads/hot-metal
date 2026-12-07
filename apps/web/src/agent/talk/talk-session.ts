import { chunkForAppend, TranscriptLedger, type TranscriptItem } from '../../lib/talk-transcript'

/**
 * One live voice conversation, seen from the server's sideband connection.
 *
 * GPT-Live speaks with the writer and decides when it needs the backend. Each
 * time it does, it sends `session.delegation.created` (with no task text), and
 * we answer from the transcript so far: the writer agent runs Claude with the
 * research tools and we send the result back as commentary, which GPT-Live
 * says in its own words. When the writer is ready for the draft (or the next version), we close
 * the call and hand the conversation to the text chat.
 */

export interface SocketLike {
  send(data: string): void
  close(code?: number, reason?: string): void
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void
  addEventListener(type: 'close' | 'error', listener: () => void): void
}

export interface DelegationResult {
  /** What the voice partner should tell the writer (plain spoken sentences). */
  speech: string
  /** What to keep in the story's history for drafting: the answer plus its sources. */
  notes?: string
  /** Set when the writer agreed it's time to write: the first draft, or the changes. */
  startWriting?: { brief: string }
}

export interface TalkOutcome {
  /** GPT-Live's close reason, or ours when it never confirmed. */
  reason: string
  items: TranscriptItem[]
  /** The writer asked for the draft or the changes; brief is null when they asked from the UI. */
  handoff: { brief: string | null } | null
  usageSeconds: number | null
}

type LogFields = Record<string, string | number | boolean | null>

export interface TalkSessionDeps {
  socket: SocketLike
  runDelegation(transcript: string, signal: AbortSignal): Promise<DelegationResult>
  onFinished(outcome: TalkOutcome): Promise<void>
  hangUp(): Promise<void>
  log(message: string, fields: LogFields): void
  /** The longest the call may run (set by the writer's plan); then it ends like "Back to typing", unless a hand-off is under way. */
  maxMs: number
  sleep?: (ms: number) => Promise<void>
}

/** Delegations can arrive before the writer's sentence is fully captioned. */
export const DELEGATION_SETTLE_MS = 700
/** After the hand-off line is queued, give the partner time to say it. */
export const HANDOFF_SPEECH_MS = 3000
export const CLOSE_TIMEOUT_MS = 10_000
export const ACK_TIMEOUT_MS = 8000
export const MAX_DELEGATIONS = 8
const FATAL_ERRORS = new Set(['session_finalization_failed'])

interface ServerEvent {
  type?: string
  event_id?: string
  client_event_id?: string
  delta?: string
  start_ms?: number
  end_ms?: number
  offset_ms?: number
  reason?: string
  delegation?: { id?: string; target?: string }
  usage?: { seconds?: number }
  error?: { code?: string | null; message?: string }
}

export class TalkSession {
  readonly ledger = new TranscriptLedger()
  private readonly seen = new Set<string>()
  private readonly abort = new AbortController()
  private readonly ackWaiters = new Map<string, () => void>()
  private readonly sleep: (ms: number) => Promise<void>
  private queue: Promise<void> = Promise.resolve()
  private pendingDelegations = 0
  private handoff: { brief: string | null } | null = null
  private usageSeconds: number | null = null
  private closing = false
  private finished = false
  private closeTimer: ReturnType<typeof setTimeout> | null = null
  private readonly maxTimer: ReturnType<typeof setTimeout>
  private timeUp = false
  private eventCounter = 0

  constructor(private readonly deps: TalkSessionDeps) {
    this.sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    deps.socket.addEventListener('message', (event) => this.onMessage(event.data))
    deps.socket.addEventListener('close', () => this.sidebandLost())
    deps.socket.addEventListener('error', () => this.sidebandLost())
    this.maxTimer = setTimeout(() => {
      // A hand-off under way closes the call itself within seconds, once the partner has said so.
      if (this.handoff && !this.closing) return
      this.timeUp = true
      this.requestClose()
    }, deps.maxMs)
  }

  get isFinished(): boolean {
    return this.finished
  }

  /**
   * The writer pressed "Back to typing" (write: false) or "Write the draft"
   * (write: true). Back to typing wins over a hand-off the partner already
   * started: the writer's last word decides whether a draft is written.
   */
  end(write: boolean): void {
    if (this.finished) return
    if (!write) this.handoff = null
    else if (!this.handoff) this.handoff = { brief: null }
    this.requestClose()
  }

  /**
   * Our connection to the call dropped (a network blip, or the agent
   * restarting). Nobody could answer lookups or save what is said from here on,
   * so hang up: the browser then hears `session.closed` and goes back to the
   * chat with what was said so far.
   */
  private sidebandLost(): void {
    if (this.finished) return
    void this.deps.hangUp().catch(() => undefined)
    void this.finish('sideband_lost')
  }

  private onMessage(data: unknown): void {
    if (typeof data !== 'string') return
    let event: ServerEvent
    try {
      event = JSON.parse(data) as ServerEvent
    } catch {
      return
    }
    // Attaching replays the last 3 seconds; replayed events keep their IDs.
    if (event.event_id) {
      if (this.seen.has(event.event_id)) return
      this.seen.add(event.event_id)
    }
    switch (event.type) {
      case 'session.input_transcript.delta':
        this.ledger.add('user', event.delta ?? '', event.start_ms ?? 0, event.end_ms ?? 0)
        return
      case 'session.output_transcript.delta':
        this.ledger.add('assistant', event.delta ?? '', event.start_ms ?? 0, event.end_ms ?? 0)
        return
      case 'session.delegation.created':
        if (event.delegation?.id && event.delegation.target === 'client')
          this.enqueueDelegation(event.delegation.id, event.offset_ms ?? 0)
        return
      case 'session.commentary.appended':
        if (event.client_event_id) {
          this.ackWaiters.get(event.client_event_id)?.()
          this.ackWaiters.delete(event.client_event_id)
        }
        return
      case 'session.usage.updated':
        this.usageSeconds = event.usage?.seconds ?? this.usageSeconds
        return
      case 'session.closed':
        this.usageSeconds = event.usage?.seconds ?? this.usageSeconds
        void this.finish(event.reason ?? 'closed')
        return
      case 'error': {
        const code = event.error?.code ?? null
        this.deps.log('Talk session error event', { code, message: event.error?.message?.slice(0, 200) ?? null })
        if (code && FATAL_ERRORS.has(code)) this.requestClose()
        return
      }
    }
  }

  private enqueueDelegation(delegationId: string, offsetMs: number): void {
    if (this.finished || this.closing) return
    if (this.pendingDelegations >= MAX_DELEGATIONS) {
      this.deps.log('Talk delegation dropped: too many pending', { pending: this.pendingDelegations })
      return
    }
    this.pendingDelegations++
    const createdAt = Date.now()
    // One backend job at a time, in order, like OpenAI's sample: later requests
    // see the answers to earlier ones in the transcript.
    this.queue = this.queue
      .then(() => this.handleDelegation(delegationId, offsetMs, createdAt))
      .catch(() => undefined)
      .finally(() => {
        this.pendingDelegations--
      })
  }

  private async handleDelegation(delegationId: string, offsetMs: number, createdAt: number): Promise<void> {
    await this.sleep(DELEGATION_SETTLE_MS)
    if (this.finished || this.closing) return
    let result: DelegationResult
    try {
      result = await this.deps.runDelegation(this.ledger.formatForBackend(), this.abort.signal)
    } catch (error) {
      if (this.finished) return
      this.deps.log('Talk delegation failed', { errorType: error instanceof Error ? error.name : 'Unknown' })
      this.sendCommentary(delegationId, 'The lookup failed. Tell the writer briefly and offer to try again.')
      return
    }
    if (this.finished) return
    const backendMs = Date.now() - createdAt
    this.ledger.addNote(result.notes ?? result.speech, offsetMs)
    const lastEventId = this.sendCommentary(delegationId, result.speech)
    // The number this prototype exists to measure: how long the writer waits.
    this.deps.log('Talk delegation answered', {
      backendMs,
      speechChars: result.speech.length,
      startsWriting: !!result.startWriting,
    })
    if (!result.startWriting) return
    if (this.closing) {
      // The writer already ended the call. Keep the brief only if they too asked for the draft.
      if (this.handoff) this.handoff = { brief: result.startWriting.brief }
      return
    }
    this.handoff = { brief: result.startWriting.brief }
    if (lastEventId) await this.waitForAck(lastEventId)
    await this.sleep(HANDOFF_SPEECH_MS)
    this.requestClose()
  }

  /** Send a result as one or more commentary appends; returns the last event ID. */
  private sendCommentary(delegationId: string, text: string): string | null {
    let last: string | null = null
    for (const content of chunkForAppend(text)) {
      last = this.nextEventId('commentary')
      this.send({ type: 'session.commentary.append', event_id: last, delegation_id: delegationId, content })
    }
    return last
  }

  private waitForAck(eventId: string): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.ackWaiters.delete(eventId)
        resolve()
      }, ACK_TIMEOUT_MS)
      this.ackWaiters.set(eventId, () => {
        clearTimeout(timer)
        resolve()
      })
    })
  }

  private requestClose(): void {
    if (this.closing || this.finished) return
    this.closing = true
    this.send({ type: 'session.close', event_id: this.nextEventId('close') })
    this.closeTimer = setTimeout(() => {
      void this.deps.hangUp().finally(() => this.finish('close_timeout'))
    }, CLOSE_TIMEOUT_MS)
  }

  private async finish(reason: string): Promise<void> {
    if (this.finished) return
    this.finished = true
    this.abort.abort(new Error('Talk session ended'))
    if (this.closeTimer) clearTimeout(this.closeTimer)
    clearTimeout(this.maxTimer)
    for (const wake of this.ackWaiters.values()) wake()
    this.ackWaiters.clear()
    try {
      this.deps.socket.close(1000, 'done')
    } catch {
      // Already closed.
    }
    this.deps.log('Talk session finished', {
      reason,
      usageSeconds: this.usageSeconds,
      handoff: !!this.handoff,
      timeUp: this.timeUp,
    })
    await this.deps.onFinished({
      reason,
      items: this.ledger.items(),
      handoff: this.handoff,
      usageSeconds: this.usageSeconds,
    })
  }

  private send(event: Record<string, unknown>): void {
    try {
      this.deps.socket.send(JSON.stringify(event))
    } catch {
      void this.finish('connection_lost')
    }
  }

  private nextEventId(kind: string): string {
    return `hm_${kind}_${++this.eventCounter}`
  }
}
