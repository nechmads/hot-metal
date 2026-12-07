/**
 * The small slice of OpenAI's GPT-Live API that Talk uses.
 *
 * GPT-Live has no browser credential: the browser sends its WebRTC offer to us,
 * we create the session here with the API key, and return OpenAI's answer. The
 * writer agent then attaches a "sideband" WebSocket to the same session to hear
 * the transcript and answer delegations. Protocol notes:
 * https://developers.openai.com/api/docs/guides/live-delegation
 */

const API = 'https://api.openai.com/v1/live/sessions'

export const LIVE_MODEL = 'gpt-live-1.1'
export const LIVE_VOICE = 'marin'

export interface LiveInputMessage {
  type: 'message'
  role: 'developer' | 'user' | 'assistant'
  content: [{ type: 'input_text' | 'output_text'; text: string }]
}

export interface CreateLiveSessionInput {
  apiKey: string
  sdp: string
  instructions: string
  input: LiveInputMessage[]
  /** Stable end-user ID OpenAI uses for abuse monitoring. */
  safetyIdentifier: string
}

export class LiveApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'LiveApiError'
  }
}

/** Start a GPT-Live WebRTC session; returns its ID and the SDP answer for the browser. */
export async function createLiveSession(input: CreateLiveSessionInput): Promise<{ sessionId: string; sdp: string }> {
  const response = await fetch(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${input.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      session: {
        model: LIVE_MODEL,
        instructions: input.instructions,
        audio: { output: { voice: LIVE_VOICE } },
        delegation: { type: 'client' },
        input: input.input,
        safety_identifier: input.safetyIdentifier,
        // The server owns delegation over the sideband. The browser only needs
        // to see captions and lifecycle, and may only ask to close.
        client: {
          data_channel: {
            allowed_client_events: ['session.close'],
            allowed_server_events: [
              { type: 'session.started' },
              { type: 'session.closed' },
              { type: 'error' },
              { type: 'session.input_transcript.delta' },
              { type: 'session.output_transcript.delta' },
              { type: 'session.delegation.created' },
              { type: 'session.commentary.appended' },
            ],
          },
        },
      },
      transport: { type: 'webrtc', sdp: input.sdp },
    }),
  })
  if (!response.ok) {
    // OpenAI error bodies describe the request, never our key; keep a short excerpt.
    const detail = (await response.text().catch(() => '')).slice(0, 300)
    throw new LiveApiError(`GPT-Live session failed (${response.status}): ${detail}`, response.status)
  }
  const body = (await response.json()) as { session?: { id?: string }; transport?: { sdp?: string } }
  if (!body.session?.id || !body.transport?.sdp) throw new LiveApiError('GPT-Live returned no session or SDP answer', 502)
  return { sessionId: body.session.id, sdp: body.transport.sdp }
}

/**
 * Attach the server's sideband WebSocket. Workers open outbound WebSockets with
 * an https URL and an Upgrade header. Attach right after creating the session:
 * OpenAI replays only the last 3 seconds of events.
 */
export async function attachSideband(apiKey: string, sessionId: string): Promise<WebSocket> {
  const response = await fetch(`${API}/${encodeURIComponent(sessionId)}/attach`, {
    headers: { Upgrade: 'websocket', Authorization: `Bearer ${apiKey}` },
  })
  const socket = response.webSocket
  if (!socket) throw new LiveApiError(`GPT-Live sideband refused (${response.status})`, response.status)
  socket.accept()
  return socket
}

const HANGUP_TIMEOUT_MS = 5000

/** Best-effort hang up, for a session whose close never confirmed. */
export async function hangUpLiveSession(apiKey: string, sessionId: string): Promise<void> {
  await fetch(`${API}/${encodeURIComponent(sessionId)}/hangup`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    // Never wait on it for long: the call's cleanup (and its keepalive) waits on this.
    signal: AbortSignal.timeout(HANGUP_TIMEOUT_MS),
  }).catch(() => undefined)
}
