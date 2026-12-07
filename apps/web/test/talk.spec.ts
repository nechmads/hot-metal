import { describe, expect, it, vi } from 'vitest'
import { chunkForAppend, TranscriptLedger } from '../src/lib/talk-transcript'
import { HANDOFF_SPEECH_MS, TalkSession, type DelegationResult, type SocketLike, type TalkOutcome } from '../src/agent/talk/talk-session'
import { collectSources, handoffMessage, talkItemsToMessages } from '../src/agent/talk/backend'
import { liveInputFromHistory } from '../src/agent/talk/prompts'
import { isTalkAllowed } from '../src/lib/talk-access'
import { parseTalkActivity, stepDetail } from '../src/lib/talk-activity'
import { TalkActivityTracker } from '../src/agent/talk/activity'
import type { ToolSet } from 'ai'

describe('TranscriptLedger', () => {
  it('joins close fragments from one speaker and splits after a pause', () => {
    const ledger = new TranscriptLedger()
    ledger.add('user', 'I want to write', 0, 900)
    ledger.add('user', ' about remote work.', 1000, 2000)
    ledger.add('assistant', 'Who is it for?', 2500, 3500)
    ledger.add('user', 'Managers.', 6000, 6800)
    expect(ledger.formatForBackend()).toBe(
      '[0.0s] writer: I want to write about remote work.\n[2.5s] partner: Who is it for?\n[6.0s] writer: Managers.',
    )
  })

  it('keeps overlapping speakers apart (full duplex)', () => {
    const ledger = new TranscriptLedger()
    ledger.add('assistant', 'So the angle', 0, 800)
    ledger.add('user', 'Right', 500, 700)
    ledger.add('assistant', ' is cost.', 900, 1500)
    const speech = ledger.items().filter((i) => i.kind === 'speech')
    expect(speech.map((s) => (s.kind === 'speech' ? s.text : ''))).toEqual(['So the angle is cost.', 'Right'])
  })

  it('places research notes on the timeline and reports speech', () => {
    const ledger = new TranscriptLedger()
    expect(ledger.hasSpeech()).toBe(false)
    ledger.add('user', 'Find stats', 0, 500)
    ledger.addNote('Gallup says 30%.', 600)
    ledger.add('assistant', 'Gallup says thirty percent.', 4000, 5000)
    expect(ledger.items().map((i) => i.kind)).toEqual(['speech', 'note', 'speech'])
    expect(ledger.hasSpeech()).toBe(true)
  })
})

describe('chunkForAppend', () => {
  const bytes = (s: string) => new TextEncoder().encode(s).length

  it('keeps short text whole', () => {
    expect(chunkForAppend('Short answer.')).toEqual(['Short answer.'])
  })

  it('splits long text between sentences under the byte limit', () => {
    const text = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} is here.`).join(' ')
    const chunks = chunkForAppend(text, 120)
    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) expect(bytes(chunk)).toBeLessThanOrEqual(120)
    expect(chunks.join(' ')).toBe(text)
  })

  it('breaks an over-long sentence and an over-long word', () => {
    const chunks = chunkForAppend(`${'word '.repeat(60)}${'x'.repeat(300)}`, 100)
    for (const chunk of chunks) expect(bytes(chunk)).toBeLessThanOrEqual(100)
    expect(chunks.join('').replace(/\s/g, '')).toBe(`${'word'.repeat(60)}${'x'.repeat(300)}`)
  })

  it('counts multi-byte characters as bytes', () => {
    for (const chunk of chunkForAppend('שלום עולם. '.repeat(40), 100)) expect(bytes(chunk)).toBeLessThanOrEqual(100)
  })
})

class FakeSocket implements SocketLike {
  sent: Record<string, unknown>[] = []
  closed = false
  private listeners: Record<string, ((event: { data: unknown }) => void)[]> = {}
  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>)
  }
  close() {
    this.closed = true
  }
  addEventListener(type: string, listener: (event: { data: unknown }) => void) {
    ;(this.listeners[type] ??= []).push(listener)
  }
  emit(event: Record<string, unknown>) {
    for (const listener of this.listeners.message ?? []) listener({ data: JSON.stringify(event) })
  }
  drop() {
    for (const listener of this.listeners.close ?? []) listener({ data: null })
  }
}

function setup(answer: (transcript: string) => DelegationResult | Promise<DelegationResult>, maxMs = 30 * 60_000) {
  const socket = new FakeSocket()
  const outcomes: TalkOutcome[] = []
  const transcripts: string[] = []
  const hangUp = vi.fn(async () => undefined)
  const session = new TalkSession({
    socket,
    runDelegation: async (transcript) => {
      transcripts.push(transcript)
      return answer(transcript)
    },
    onFinished: async (outcome) => {
      outcomes.push(outcome)
    },
    hangUp,
    log: () => undefined,
    maxMs,
    sleep: async () => undefined,
  })
  return { socket, session, outcomes, transcripts, hangUp }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('TalkSession', () => {
  it("lets a hand-off under way at the plan's limit close the call itself", async () => {
    vi.useFakeTimers()
    try {
      let release!: () => void
      const gate = new Promise<void>((resolve) => (release = resolve))
      const { socket, session, outcomes } = setup(() => ({ speech: 'Let me write it.', startWriting: { brief: 'Angle: focus' } }), 60_000)
      // Hold the pause for the partner's hand-off line; every other wait passes at once.
      ;(session as unknown as { sleep: (ms: number) => Promise<void> }).sleep = (ms) => (ms === HANDOFF_SPEECH_MS ? gate : Promise.resolve())
      socket.emit({ type: 'session.input_transcript.delta', event_id: 'i1', delta: 'Write it.', start_ms: 0, end_ms: 500 })
      socket.emit({ type: 'session.delegation.created', event_id: 'd1', offset_ms: 600, delegation: { id: 'del_1', target: 'client' } })
      await vi.advanceTimersByTimeAsync(1000)
      const append = socket.sent.find((e) => e.type === 'session.commentary.append')
      socket.emit({ type: 'session.commentary.appended', event_id: 'a1', client_event_id: append?.event_id })
      await vi.advanceTimersByTimeAsync(60_000)
      expect(socket.sent.some((e) => e.type === 'session.close')).toBe(false)
      release()
      await vi.advanceTimersByTimeAsync(0)
      expect(socket.sent.filter((e) => e.type === 'session.close')).toHaveLength(1)
      socket.emit({ type: 'session.closed', event_id: 'c1', reason: 'close_requested' })
      await vi.runAllTimersAsync()
      expect(outcomes[0]?.handoff).toEqual({ brief: 'Angle: focus' })
    } finally {
      vi.useRealTimers()
    }
  })

  it("ends the call at the plan's limit and keeps what was said, without a draft", async () => {
    vi.useFakeTimers()
    try {
      const { socket, outcomes } = setup(() => ({ speech: 'ok' }), 10 * 60_000)
      socket.emit({ type: 'session.input_transcript.delta', event_id: 'i1', delta: 'Remote work and focus.', start_ms: 0, end_ms: 900 })
      vi.advanceTimersByTime(10 * 60_000 - 1)
      expect(socket.sent.some((e) => e.type === 'session.close')).toBe(false)
      vi.advanceTimersByTime(1)
      expect(socket.sent.filter((e) => e.type === 'session.close')).toHaveLength(1)
      socket.emit({ type: 'session.closed', event_id: 'c1', reason: 'close_requested' })
      await vi.runAllTimersAsync()
      expect(outcomes).toHaveLength(1)
      expect(outcomes[0]?.handoff).toBeNull()
      expect(outcomes[0]?.items).toEqual([expect.objectContaining({ kind: 'speech', speaker: 'user' })])
    } finally {
      vi.useRealTimers()
    }
  })

  it('answers a delegation from the transcript with commentary on its ID', async () => {
    const { socket, transcripts } = setup(() => ({ speech: 'Gallup found thirty percent.' }))
    socket.emit({ type: 'session.input_transcript.delta', event_id: 'e1', delta: 'How many work remotely?', start_ms: 0, end_ms: 900 })
    socket.emit({ type: 'session.delegation.created', event_id: 'e2', offset_ms: 950, delegation: { id: 'del_1', target: 'client' } })
    await flush()
    expect(transcripts).toEqual(['[0.0s] writer: How many work remotely?'])
    expect(socket.sent).toEqual([
      { type: 'session.commentary.append', event_id: 'hm_commentary_1', delegation_id: 'del_1', content: 'Gallup found thirty percent.' },
    ])
  })

  it('ignores replayed events with an ID it has seen', async () => {
    const { socket, transcripts } = setup(() => ({ speech: 'ok' }))
    const delegation = { type: 'session.delegation.created', event_id: 'same', delegation: { id: 'del_1', target: 'client' } }
    socket.emit(delegation)
    socket.emit(delegation)
    await flush()
    await flush()
    expect(transcripts).toHaveLength(1)
  })

  it('tells the partner when a lookup fails', async () => {
    const { socket } = setup(() => {
      throw new Error('boom')
    })
    socket.emit({ type: 'session.delegation.created', event_id: 'e1', delegation: { id: 'del_1', target: 'client' } })
    await flush()
    expect(socket.sent[0]).toMatchObject({ type: 'session.commentary.append', delegation_id: 'del_1' })
  })

  it('closes the call after a start-writing answer and reports the hand-off', async () => {
    const { socket, outcomes } = setup(() => ({ speech: 'Switching to writing.', notes: 'notes', startWriting: { brief: 'Angle: cost' } }))
    socket.emit({ type: 'session.input_transcript.delta', event_id: 'e1', delta: 'Write it.', start_ms: 0, end_ms: 500 })
    socket.emit({ type: 'session.delegation.created', event_id: 'e2', offset_ms: 600, delegation: { id: 'del_1', target: 'client' } })
    await flush()
    socket.emit({ type: 'session.commentary.appended', event_id: 'e3', client_event_id: 'hm_commentary_1' })
    await flush()
    await flush()
    expect(socket.sent[socket.sent.length - 1]).toMatchObject({ type: 'session.close' })
    socket.emit({ type: 'session.closed', event_id: 'e4', reason: 'close_requested', usage: { seconds: 42 } })
    await flush()
    expect(outcomes).toHaveLength(1)
    expect(outcomes[0]).toMatchObject({ reason: 'close_requested', handoff: { brief: 'Angle: cost' }, usageSeconds: 42 })
    expect(outcomes[0].items.map((i) => i.kind)).toEqual(['speech', 'note'])
    expect(socket.closed).toBe(true)
  })

  it('ends from the UI once, and the last choice decides the hand-off', async () => {
    const { socket, session, outcomes } = setup(() => ({ speech: 'x' }))
    session.end(false)
    session.end(true)
    expect(socket.sent.filter((e) => e.type === 'session.close')).toHaveLength(1)
    socket.emit({ type: 'session.closed', event_id: 'c', reason: 'close_requested' })
    socket.drop()
    await flush()
    expect(outcomes).toHaveLength(1)
    expect(outcomes[0].handoff).toEqual({ brief: null })
  })

  it('hangs the call up and finishes when the sideband drops', async () => {
    const { socket, outcomes, hangUp } = setup(() => ({ speech: 'x' }))
    socket.drop()
    await flush()
    expect(hangUp).toHaveBeenCalledOnce()
    expect(outcomes[0]).toMatchObject({ reason: 'sideband_lost', handoff: null })
  })

  it('does not hang up when the sideband closes after the call ended', async () => {
    const { socket, hangUp } = setup(() => ({ speech: 'x' }))
    socket.emit({ type: 'session.closed', event_id: 'c', reason: 'close_requested' })
    socket.drop()
    await flush()
    expect(hangUp).not.toHaveBeenCalled()
  })

  it('lets Back to typing cancel a hand-off the partner started', async () => {
    const { socket, session, outcomes } = setup(() => ({ speech: 'Writing now.', startWriting: { brief: 'Angle: cost' } }))
    socket.emit({ type: 'session.delegation.created', event_id: 'e1', delegation: { id: 'del_1', target: 'client' } })
    await flush()
    session.end(false)
    socket.emit({ type: 'session.closed', event_id: 'c', reason: 'close_requested' })
    await flush()
    expect(outcomes[0].handoff).toBeNull()
  })

  it('ignores a hand-off that arrives after the writer went back to typing', async () => {
    let answer!: (result: DelegationResult) => void
    const { socket, session, outcomes } = setup(() => new Promise<DelegationResult>((resolve) => (answer = resolve)))
    socket.emit({ type: 'session.delegation.created', event_id: 'e1', delegation: { id: 'del_1', target: 'client' } })
    await flush()
    session.end(false)
    answer({ speech: 'Writing now.', startWriting: { brief: 'Angle: cost' } })
    await flush()
    socket.emit({ type: 'session.closed', event_id: 'c', reason: 'close_requested' })
    await flush()
    expect(outcomes[0].handoff).toBeNull()
  })

  it('keeps the partner\'s brief when the writer also asked for the draft', async () => {
    let answer!: (result: DelegationResult) => void
    const { socket, session, outcomes } = setup(() => new Promise<DelegationResult>((resolve) => (answer = resolve)))
    socket.emit({ type: 'session.delegation.created', event_id: 'e1', delegation: { id: 'del_1', target: 'client' } })
    await flush()
    session.end(true)
    answer({ speech: 'Writing now.', startWriting: { brief: 'Angle: cost' } })
    await flush()
    socket.emit({ type: 'session.closed', event_id: 'c', reason: 'close_requested' })
    await flush()
    expect(outcomes[0].handoff).toEqual({ brief: 'Angle: cost' })
  })

  it('hangs up when the close is never confirmed', async () => {
    vi.useFakeTimers()
    try {
      const { session, outcomes, hangUp } = setup(() => ({ speech: 'x' }))
      session.end(false)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(hangUp).toHaveBeenCalledOnce()
      expect(outcomes[0]).toMatchObject({ reason: 'close_timeout' })
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('talk messages', () => {
  it('turns the transcript into chat messages, joining same-side lines', () => {
    let n = 0
    const messages = talkItemsToMessages(
      [
        { kind: 'speech', speaker: 'user', text: 'Idea one.', startMs: 0, endMs: 1 },
        { kind: 'speech', speaker: 'user', text: 'Idea two.', startMs: 5000, endMs: 6000 },
        { kind: 'note', text: 'Found X.', atMs: 6100 },
        { kind: 'speech', speaker: 'assistant', text: 'X is true.', startMs: 7000, endMs: 8000 },
        { kind: 'speech', speaker: 'user', text: '   ', startMs: 9000, endMs: 9100 },
      ],
      () => `m${++n}`,
    )
    expect(messages.map((m) => [m.role, m.parts[0]])).toEqual([
      ['user', { type: 'text', text: 'Idea one.\n\nIdea two.' }],
      ['assistant', { type: 'text', text: 'Research notes:\nFound X.\n\nX is true.' }],
    ])
    expect(messages[0].metadata).toEqual({ source: 'talk' })
  })

  it('writes the hand-off with and without a brief', () => {
    expect(handoffMessage(null)).toContain('write the first draft now')
    expect(handoffMessage('Angle: cost')).toContain('Brief from our conversation:\nAngle: cost')
  })

  it('collects sources from the research tools without duplicates', () => {
    const sources = collectSources([
      { results: [{ title: 'A', url: 'https://a.example' }, { title: 'A again', url: 'https://a.example' }] },
      { citations: [{ url: 'https://b.example' }], sources: [{ url: 'ftp://nope' }] },
      { url: 'https://c.example', title: 'C' },
      'not an object',
    ])
    expect(sources).toEqual([
      { url: 'https://a.example', title: 'A' },
      { url: 'https://b.example', title: null },
      { url: 'https://c.example', title: 'C' },
    ])
  })

  it('seeds GPT-Live with recent chat text and a greeting', () => {
    const input = liveInputFromHistory([
      { id: '1', role: 'user', parts: [{ type: 'text', text: 'A post on remote work' }] },
      { id: '2', role: 'assistant', parts: [{ type: 'text', text: 'Who is it for?' }] },
      { id: '3', role: 'assistant', parts: [{ type: 'step-start' }] },
    ])
    expect(input.map((m) => m.role)).toEqual(['user', 'assistant', 'developer'])
    expect(input[1].content[0]).toEqual({ type: 'output_text', text: 'Who is it for?' })
    expect(input[2].content[0].text).toContain('switched from typing to talking')
    expect(liveInputFromHistory([])[0].content[0].text).toContain('ask what this story is about')
  })
})

describe('isTalkAllowed', () => {
  const env = { OPENAI_API_KEY: 'sk-test', TALK_ALLOWLIST: 'user_abc, Ada@Example.com' }
  it('allows listed IDs and emails only when the key is set', () => {
    expect(isTalkAllowed(env, { userId: 'user_abc' })).toBe(true)
    expect(isTalkAllowed(env, { userId: 'user_x', email: 'ada@example.com' })).toBe(true)
    expect(isTalkAllowed(env, { userId: 'USER_ABC' })).toBe(false)
    expect(isTalkAllowed({ ...env, OPENAI_API_KEY: undefined }, { userId: 'user_abc' })).toBe(false)
    expect(isTalkAllowed({ OPENAI_API_KEY: 'k' }, { userId: 'user_abc' })).toBe(false)
  })

  it('opens to everyone with *, still only with the key', () => {
    expect(isTalkAllowed({ OPENAI_API_KEY: 'k', TALK_ALLOWLIST: '*' }, { userId: 'user_anyone' })).toBe(true)
    expect(isTalkAllowed({ OPENAI_API_KEY: 'k', TALK_ALLOWLIST: 'user_abc, *' }, { userId: 'user_x' })).toBe(true)
    expect(isTalkAllowed({ TALK_ALLOWLIST: '*' }, { userId: 'user_anyone' })).toBe(false)
  })
})

describe('talk activity', () => {
  it('shows the query, the page host or the question', () => {
    expect(stepDetail('search_web', { query: '  remote   work stats ' })).toBe('remote work stats')
    expect(stepDetail('crawl_url', { url: 'https://www.gallup.com/workplace' })).toBe('gallup.com')
    expect(stepDetail('crawl_url', { url: 'javascript:alert(1)' })).toBeNull()
    expect(stepDetail('research_topic', { question: 'x'.repeat(200) })?.length).toBe(80)
    expect(stepDetail('search_web', null)).toBeNull()
  })

  it('reports each tool call as it starts and ends, and keeps the sources', async () => {
    const snapshots: { busy: boolean; steps: { id: string; state: string; detail: string | null }[]; sources: { url: string }[] }[] = []
    const tracker = new TalkActivityTracker((snapshot) => snapshots.push(structuredClone(snapshot)))
    const tools = tracker.observe({
      search_web: { execute: async () => ({ results: [{ url: 'https://a.example', title: 'A' }] }) },
      // Like the real research tools: failures come back as `{ success: false }`, not thrown.
      crawl_url: { execute: async () => ({ success: false, error: 'blocked' }) },
      ask_question: {
        execute: async () => {
          throw new Error('boom')
        },
      },
    } as unknown as ToolSet)
    tracker.begin()
    const run = (name: string, input: unknown, id: string) =>
      (tools[name].execute as (input: unknown, options: { toolCallId: string }) => Promise<unknown>)(input, { toolCallId: id })
    await run('search_web', { query: 'remote work' }, 't1')
    await run('crawl_url', { url: 'https://b.example/x' }, 't2')
    await expect(run('ask_question', { question: 'why?' }, 't3')).rejects.toThrow('boom')
    tracker.end()
    expect(snapshots[0]).toEqual({ busy: true, steps: [], sources: [] })
    expect(snapshots[1].steps).toEqual([{ id: 't1', tool: 'search_web', detail: 'remote work', state: 'running' }])
    const last = snapshots[snapshots.length - 1]
    expect(last.busy).toBe(false)
    expect(last.steps.map((s) => [s.id, s.state])).toEqual([['t1', 'done'], ['t2', 'failed'], ['t3', 'failed']])
    expect(last.sources).toEqual([{ url: 'https://a.example', title: 'A' }])
    // The next lookup starts a fresh trail but keeps what was found.
    tracker.begin()
    expect(snapshots[snapshots.length - 1]).toMatchObject({ busy: true, steps: [], sources: [{ url: 'https://a.example' }] })
  })

  it('keeps the most recent sources, and reads news links', async () => {
    let latest: { url: string }[] = []
    const tracker = new TalkActivityTracker((snapshot) => (latest = snapshot.sources))
    const page = (n: number) => ({ url: `https://s${n}.example`, title: null })
    const tools = tracker.observe({
      search_web: { execute: async (input: { n: number[] }) => ({ results: input.n.map(page) }) },
      search_news: { execute: async () => ({ results: [{ title: 'News', link: 'https://news.example/a' }] }) },
    } as unknown as ToolSet)
    const run = (name: string, input: unknown, id: string) =>
      (tools[name].execute as (input: unknown, options: { toolCallId: string }) => Promise<unknown>)(input, { toolCallId: id })
    tracker.begin()
    await run('search_web', { n: [1, 2, 3, 4, 5, 6, 7, 8] }, 'a')
    await run('search_web', { n: [9, 10, 11, 12, 13, 1] }, 'b')
    await run('search_news', {}, 'c')
    expect(latest).toHaveLength(12)
    // Each result goes in best-ranked last. The oldest finds (8, 7) gave way;
    // 1 was found again, so it counts as recent.
    const urls = latest.map((s) => s.url)
    expect(urls).not.toContain('https://s8.example')
    expect(urls).not.toContain('https://s7.example')
    expect(urls).toContain('https://s1.example')
    expect(urls.slice(-3)).toEqual(['https://s10.example', 'https://s9.example', 'https://news.example/a'])
  })

  it('reads only well-formed activity messages', () => {
    const message = {
      type: 'talk-activity',
      liveSessionId: 'sess_1',
      busy: true,
      steps: [{ id: 't1', tool: 'search_web', detail: 'q', state: 'running' }, { id: 't2', tool: 'x', state: 'weird' }],
      sources: [{ url: 'https://a.example', title: 'A' }, { url: 'javascript:alert(1)' }],
    }
    expect(parseTalkActivity(JSON.stringify(message))).toEqual({
      ...message,
      steps: [message.steps[0]],
      sources: [message.sources[0]],
    })
    expect(parseTalkActivity('{"type":"cf_agent_state"}')).toBeNull()
    expect(parseTalkActivity('{"type":"talk-activity"}')).toBeNull()
    expect(parseTalkActivity('not json "talk-activity"')).toBeNull()
  })
})
