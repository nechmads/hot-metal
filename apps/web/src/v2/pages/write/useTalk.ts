import { useCallback, useEffect, useRef, useState } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { endTalk, startTalk } from '@/lib/api'
import { TranscriptLedger } from '@/lib/talk-transcript'
import { parseTalkActivity, type TalkSource, type TalkStep } from '@/lib/talk-activity'

/**
 * Talk: a live voice call with the writing partner (OpenAI GPT-Live over
 * WebRTC). Audio goes straight between this browser and OpenAI; our server
 * creates the call and answers the partner's lookups on its own connection.
 * This hook only carries audio, shows captions, and ends the call.
 */

export type TalkStatus = 'idle' | 'connecting' | 'live' | 'ending'

/** Why a call ended, for analytics. The first reason given wins. */
type EndReason = 'typing' | 'draft' | 'time_limit' | 'safety' | 'dropped' | 'left' | 'closed'

export interface TalkCaptions {
  you: string
  partner: string
}

/** What the partner's current lookup is doing, and everything found so far. */
export interface TalkResearch {
  busy: boolean
  steps: TalkStep[]
  sources: TalkSource[]
}

const NO_RESEARCH: TalkResearch = { busy: false, steps: [], sources: [] }

const ICE_TIMEOUT_MS = 10_000
const CLOSE_TIMEOUT_MS = 15_000
const CAPTION_CHARS = 180
/** The countdown shows for the call's last minute. */
const COUNTDOWN_FROM_S = 60
/** The server's clock starts a moment before ours, so its close lands a little early. */
const LIMIT_SLACK_MS = 15_000

interface LiveEvent {
  type?: string
  delta?: string
  start_ms?: number
  end_ms?: number
  reason?: string
  error?: { message?: string }
}

function tail(text: string): string {
  const trimmed = text.trim()
  return trimmed.length > CAPTION_CHARS ? `…${trimmed.slice(-CAPTION_CHARS)}` : trimmed
}

function waitForIce(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      peer.removeEventListener('icegatheringstatechange', check)
      reject(new Error('Could not set up the connection'))
    }, ICE_TIMEOUT_MS)
    function check() {
      if (peer.iceGatheringState !== 'complete') return
      clearTimeout(timer)
      peer.removeEventListener('icegatheringstatechange', check)
      resolve()
    }
    peer.addEventListener('icegatheringstatechange', check)
  })
}

/** Loudness 0..1 of a stream, read on demand. */
function meter(context: AudioContext, stream: MediaStream): () => number {
  const analyser = context.createAnalyser()
  analyser.fftSize = 512
  context.createMediaStreamSource(stream).connect(analyser)
  const data = new Uint8Array(analyser.fftSize)
  return () => {
    analyser.getByteTimeDomainData(data)
    let sum = 0
    for (const v of data) sum += ((v - 128) / 128) ** 2
    return Math.min(1, Math.sqrt(sum / data.length) * 4)
  }
}

/** `revising`: the story has a draft, so the call is about changes to it. */
export function useTalk(sessionId: string, revising: boolean) {
  const [status, setStatus] = useState<TalkStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [captions, setCaptions] = useState<TalkCaptions>({ you: '', partner: '' })
  const [lookingUp, setLookingUp] = useState(false)
  const [muted, setMuted] = useState(false)
  const [research, setResearch] = useState<TalkResearch>(NO_RESEARCH)
  /** The browser wouldn't start the partner's audio without another tap. */
  const [audioBlocked, setAudioBlocked] = useState(false)
  /** Seconds until the plan's limit ends the call; null until its last minute. */
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)

  const peer = useRef<RTCPeerConnection | null>(null)
  const mic = useRef<MediaStream | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const channel = useRef<RTCDataChannel | null>(null)
  const audioContext = useRef<AudioContext | null>(null)
  const frame = useRef<number | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clock = useRef<ReturnType<typeof setInterval> | null>(null)
  /** When the server will end this call (our clock), and the plan's minutes. */
  const limit = useRef<{ endsAt: number; minutes: number } | null>(null)
  const ledger = useRef(new TranscriptLedger())
  /** The server's ID for the current call, once it has started. */
  const callId = useRef<string | null>(null)
  /** Bumped by every teardown, so a start that is still awaiting knows it was abandoned. */
  const attempt = useRef(0)
  /** The call panel: gets `--you` and `--them` (0..1) every frame, without re-rendering. */
  const levels = useRef<HTMLElement | null>(null)
  const statusRef = useRef<TalkStatus>('idle')
  statusRef.current = status
  /** When the call went live, and why it is ending: for the Talk Ended event. */
  const liveAt = useRef<number | null>(null)
  const endReason = useRef<EndReason | null>(null)
  const revisingRef = useRef(revising)
  revisingRef.current = revising

  const teardown = useCallback(() => {
    if (liveAt.current !== null) {
      AnalyticsManager.track(AnalyticsEvent.TalkEnded, {
        reason: endReason.current ?? 'closed',
        seconds: Math.round((Date.now() - liveAt.current) / 1000),
      })
    }
    liveAt.current = null
    endReason.current = null
    attempt.current++
    callId.current = null
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = null
    if (clock.current) clearInterval(clock.current)
    clock.current = null
    limit.current = null
    setSecondsLeft(null)
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
    channel.current?.close()
    channel.current = null
    peer.current?.close()
    peer.current = null
    for (const track of mic.current?.getTracks() ?? []) track.stop()
    mic.current = null
    if (audio.current) {
      audio.current.pause()
      audio.current.srcObject = null
    }
    void audioContext.current?.close().catch(() => undefined)
    audioContext.current = null
    setLookingUp(false)
    setMuted(false)
    setAudioBlocked(false)
    setStatus('idle')
  }, [])

  const onEvent = useCallback(
    (raw: unknown) => {
      if (typeof raw !== 'string') return
      let event: LiveEvent
      try {
        event = JSON.parse(raw) as LiveEvent
      } catch {
        return
      }
      switch (event.type) {
        case 'session.started':
          setStatus('live')
          if (liveAt.current === null) {
            liveAt.current = Date.now()
            AnalyticsManager.track(AnalyticsEvent.TalkStarted, { revising: revisingRef.current })
          }
          return
        case 'session.input_transcript.delta':
        case 'session.output_transcript.delta': {
          const speaker = event.type === 'session.input_transcript.delta' ? 'user' : 'assistant'
          ledger.current.add(speaker, event.delta ?? '', event.start_ms ?? 0, event.end_ms ?? 0)
          const spoken = ledger.current.items().filter((i) => i.kind === 'speech')
          const last = (who: 'user' | 'assistant') => {
            for (let i = spoken.length - 1; i >= 0; i--) {
              const item = spoken[i]
              if (item.kind === 'speech' && item.speaker === who) return tail(item.text)
            }
            return ''
          }
          setCaptions({ you: last('user'), partner: last('assistant') })
          return
        }
        case 'session.delegation.created':
          setLookingUp(true)
          return
        case 'session.commentary.appended':
          setLookingUp(false)
          return
        case 'error':
          // Errors that don't end the call (a moderation cut, say) only log.
          console.warn('Talk error', event.error?.message)
          return
        case 'session.closed':
          if (event.reason === 'content') {
            endReason.current ??= 'safety'
            setError('The call was ended by a safety filter.')
          } else if (event.reason === 'connection_lost') {
            endReason.current ??= 'dropped'
            setError('The connection dropped.')
          } else if (statusRef.current !== 'ending' && limit.current && Date.now() >= limit.current.endsAt - LIMIT_SLACK_MS) {
            endReason.current ??= 'time_limit'
            setError(`Calls on your plan last up to ${limit.current.minutes} minutes. What you said is in the chat.`)
          }
          // Closed without the writer asking: our server lost its connection,
          // another tab took over, or the partner handed over to the draft.
          else if (statusRef.current !== 'ending') setError('The call ended. What you said is in the chat.')
          teardown()
          return
      }
    },
    [teardown],
  )

  const start = useCallback(async () => {
    if (statusRef.current !== 'idle') return
    const mine = ++attempt.current
    // Cancelled (Back to typing, or leaving the room) while this start was awaiting.
    const abandoned = () => attempt.current !== mine
    setError(null)
    setCaptions({ you: '', partner: '' })
    setResearch(NO_RESEARCH)
    ledger.current = new TranscriptLedger()
    setStatus('connecting')
    // Created inside the click so the browser lets it play.
    const player = audio.current ?? new Audio()
    player.autoplay = true
    audio.current = player
    let started: string | null = null
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (abandoned()) {
        for (const track of stream.getTracks()) track.stop()
        return
      }
      // From here on everything is in refs, so a teardown releases it.
      mic.current = stream
      const connection = new RTCPeerConnection()
      peer.current = connection
      const context = new AudioContext()
      audioContext.current = context
      const you = meter(context, stream)
      let them: (() => number) | null = null
      connection.addEventListener('track', (event) => {
        const remote = new MediaStream([event.track])
        player.srcObject = remote
        void player.play().catch(() => setAudioBlocked(true))
        them = meter(context, remote)
      })
      connection.addEventListener('connectionstatechange', () => {
        if (connection.connectionState === 'failed' && peer.current === connection) {
          endReason.current ??= 'dropped'
          setError('The connection dropped.')
          teardown()
        }
      })
      for (const track of stream.getAudioTracks()) connection.addTrack(track, stream)
      // The event channel must exist before the offer. Its label is fixed by OpenAI.
      const events = connection.createDataChannel('oai-events')
      channel.current = events
      events.addEventListener('message', (e) => onEvent(e.data))

      await connection.setLocalDescription(await connection.createOffer())
      await waitForIce(connection)
      if (abandoned()) return
      const offer = connection.localDescription?.sdp
      if (!offer) throw new Error('Could not set up the connection')
      const answer = await startTalk(sessionId, offer)
      started = answer.liveSessionId
      // The server has a live call now: end it if the writer left meanwhile.
      if (abandoned()) {
        void endTalk(sessionId, started, false).catch(() => undefined)
        return
      }
      callId.current = started
      const endsAt = Date.now() + answer.maxSeconds * 1000
      limit.current = { endsAt, minutes: Math.round(answer.maxSeconds / 60) }
      clock.current = setInterval(() => {
        const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
        setSecondsLeft(left <= COUNTDOWN_FROM_S ? left : null)
      }, 1000)
      await connection.setRemoteDescription({ type: 'answer', sdp: answer.sdp })
      if (abandoned()) return

      const draw = () => {
        const el = levels.current
        if (el) {
          el.style.setProperty('--you', you().toFixed(3))
          el.style.setProperty('--them', (them?.() ?? 0).toFixed(3))
        }
        frame.current = requestAnimationFrame(draw)
      }
      frame.current = requestAnimationFrame(draw)
    } catch (e) {
      // A call the server started but we couldn't join would bill until it times out.
      if (started) void endTalk(sessionId, started, false).catch(() => undefined)
      if (abandoned()) return
      const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      setError(denied ? 'Allow the microphone to talk.' : e instanceof Error ? e.message : 'Voice could not start.')
      teardown()
    }
  }, [sessionId, onEvent, teardown])

  /** End the call. `write` asks the writer to start the draft (or the changes) from it. */
  const end = useCallback(
    async (write: boolean) => {
      if (statusRef.current === 'idle' || statusRef.current === 'ending') return
      const id = callId.current
      // Still connecting: end the server's call if it has one yet; otherwise
      // start() sees the teardown and ends it once the server answers.
      if (statusRef.current === 'connecting' || !id) {
        if (id) void endTalk(sessionId, id, false).catch(() => undefined)
        teardown()
        return
      }
      setStatus('ending')
      endReason.current ??= write ? 'draft' : 'typing'
      let ended = false
      try {
        ended = (await endTalk(sessionId, id, write)).ended
      } catch {
        // Fall through to closing from here.
      }
      if (callId.current !== id) return // the call closed while we asked
      if (!ended) {
        // The server lost the call (a restart, say): close it from here.
        channel.current?.send(JSON.stringify({ type: 'session.close' }))
        if (write)
          setError(
            revisingRef.current
              ? 'The call dropped on our side, so the changes didn’t start. Ask for them here.'
              : 'The call dropped on our side, so the draft didn’t start. Ask for it here.',
          )
      }
      closeTimer.current = setTimeout(teardown, CLOSE_TIMEOUT_MS)
    },
    [sessionId, teardown],
  )

  /** Retry the partner's audio from a tap, after the browser blocked it. */
  const resumeAudio = useCallback(() => {
    void audio.current
      ?.play()
      .then(() => setAudioBlocked(false))
      .catch(() => undefined)
  }, [])

  const toggleMute = useCallback(() => {
    const next = !muted
    for (const track of mic.current?.getAudioTracks() ?? []) track.enabled = !next
    setMuted(next)
  }, [muted])

  // Leaving the room ends the call; the server keeps what was said.
  useEffect(
    () => () => {
      const id = callId.current
      if (id && statusRef.current !== 'ending') void endTalk(sessionId, id, false).catch(() => undefined)
      endReason.current ??= 'left'
      teardown()
    },
    [sessionId, teardown],
  )

  /** Feed every message from the story's agent connection here; only this call's research activity is kept. */
  const onAgentMessage = useCallback((data: unknown) => {
    const activity = parseTalkActivity(data)
    if (!activity || activity.liveSessionId !== callId.current) return
    setResearch({ busy: activity.busy, steps: activity.steps, sources: activity.sources })
  }, [])

  return {
    status,
    error,
    captions,
    lookingUp,
    research,
    secondsLeft,
    audioBlocked,
    resumeAudio,
    muted,
    start,
    end,
    toggleMute,
    onAgentMessage,
    levels,
    dismissError: () => setError(null),
  }
}
