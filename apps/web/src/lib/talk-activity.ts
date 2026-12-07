/**
 * What the writing partner is doing while it looks something up during a Talk
 * call, as the server broadcasts it on the story's agent connection. Shared by
 * the writer agent (which sends it) and the writing room (which shows it).
 */

export type TalkStepState = 'running' | 'done' | 'failed'

export interface TalkStep {
  /** The tool call's ID. */
  id: string
  tool: string
  /** The query, page host or question, short enough to show. */
  detail: string | null
  state: TalkStepState
}

export interface TalkSource {
  url: string
  title: string | null
}

export interface TalkActivity {
  type: 'talk-activity'
  liveSessionId: string
  /** A lookup is running on the server. */
  busy: boolean
  /** The steps of the current (or last) lookup. */
  steps: TalkStep[]
  /** Every source found so far in this call, oldest first. */
  sources: TalkSource[]
}

const DETAIL_CHARS = 80

function clip(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > DETAIL_CHARS ? `${flat.slice(0, DETAIL_CHARS - 1)}…` : flat
}

/** A page's host without `www.`, or null when it isn't a web address. */
export function hostOf(url: string): string | null {
  try {
    const { protocol, hostname } = new URL(url)
    if (protocol !== 'http:' && protocol !== 'https:') return null
    return hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

/** The part of a research tool's input worth showing: the query, the page or the question. */
export function stepDetail(tool: string, input: unknown): string | null {
  if (!input || typeof input !== 'object') return null
  const record = input as Record<string, unknown>
  if (tool === 'crawl_url') return typeof record.url === 'string' ? hostOf(record.url) : null
  if (tool === 'get_draft') return typeof record.version === 'number' ? `version ${record.version}` : null
  const text = record.query ?? record.question
  return typeof text === 'string' && text.trim() ? clip(text) : null
}

const STEP_STATES = new Set<TalkStepState>(['running', 'done', 'failed'])

/** Read a `talk-activity` message from the agent connection; null for anything else. */
export function parseTalkActivity(data: unknown): TalkActivity | null {
  if (typeof data !== 'string' || !data.includes('"talk-activity"')) return null
  let value: unknown
  try {
    value = JSON.parse(data)
  } catch {
    return null
  }
  if (!value || typeof value !== 'object') return null
  const message = value as Record<string, unknown>
  if (message.type !== 'talk-activity' || typeof message.liveSessionId !== 'string') return null
  const steps = Array.isArray(message.steps)
    ? message.steps.flatMap((raw): TalkStep[] => {
        const step = raw as Record<string, unknown> | null
        if (!step || typeof step.id !== 'string' || typeof step.tool !== 'string') return []
        if (!STEP_STATES.has(step.state as TalkStepState)) return []
        return [{ id: step.id, tool: step.tool, detail: typeof step.detail === 'string' ? step.detail : null, state: step.state as TalkStepState }]
      })
    : []
  const sources = Array.isArray(message.sources)
    ? message.sources.flatMap((raw): TalkSource[] => {
        const source = raw as Record<string, unknown> | null
        if (!source || typeof source.url !== 'string' || !hostOf(source.url)) return []
        return [{ url: source.url, title: typeof source.title === 'string' ? source.title : null }]
      })
    : []
  return { type: 'talk-activity', liveSessionId: message.liveSessionId, busy: message.busy === true, steps, sources }
}
