import { generateText, isStepCount, tool, type LanguageModel, type ModelMessage, type ToolSet, type UIMessage } from 'ai'
import { z } from 'zod'
import { backendInstructions, type StoryContext } from './prompts'
import type { DelegationResult } from './talk-session'
import type { TranscriptItem } from '../../lib/talk-transcript'

/** The research tools voice mode may use. Drafting and publishing stay in text. */
export const TALK_RESEARCH_TOOLS = ['search_web', 'search_news', 'crawl_url', 'ask_question', 'research_topic'] as const
/** Once the story has a draft, the backend reads it with the text chat's own tools. Saving stays in text. */
export const TALK_DRAFT_TOOLS = ['get_current_draft', 'get_draft', 'list_drafts'] as const

/**
 * The tools Claude may use for one lookup: the research tools, plus the read-only
 * draft tools once the story has a draft. Never save_draft: writing happens in
 * the text chat after the hand-off.
 */
export function pickTalkTools(research: ToolSet, drafts: ToolSet | null): ToolSet {
  const tools: ToolSet = {}
  for (const name of TALK_RESEARCH_TOOLS) if (research[name]) tools[name] = research[name]
  if (drafts) for (const name of TALK_DRAFT_TOOLS) if (drafts[name]) tools[name] = drafts[name]
  return tools
}

/** Only research finds sources; a draft's own citations aren't news to the writer. */
export function findsSources(toolName: string): boolean {
  return (TALK_RESEARCH_TOOLS as readonly string[]).includes(toolName)
}

const MAX_SOURCES = 8
const FALLBACK_SPEECH = 'Sorry, I could not get an answer for that. Ask the writer whether to try again.'

interface Source {
  url: string
  title: string | null
}

/** Pull `{url, title}` pairs out of whatever the research tools returned. */
export function collectSources(outputs: unknown[]): Source[] {
  const found = new Map<string, Source>()
  const visit = (value: unknown, depth: number) => {
    if (found.size >= MAX_SOURCES || depth > 3 || !value || typeof value !== 'object') return
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry, depth + 1)
      return
    }
    const record = value as Record<string, unknown>
    // News results name their address `link`; everything else uses `url`.
    const url = typeof record.url === 'string' ? record.url : typeof record.link === 'string' ? record.link : null
    if (url && /^https?:\/\//.test(url) && !found.has(url))
      found.set(url, { url, title: typeof record.title === 'string' ? record.title : null })
    for (const key of ['results', 'citations', 'sources']) visit(record[key], depth + 1)
  }
  for (const output of outputs) visit(output, 0)
  return [...found.values()]
}

export interface TalkBackendInput {
  model: LanguageModel
  story: StoryContext
  /** The story has a draft: the call is about changes, and ends in a new version. */
  revising: boolean
  /** The story's text chat before this call, already converted for the model. */
  history: ModelMessage[]
  transcript: string
  tools: ToolSet
  signal: AbortSignal
}

/** Answer one delegation from the voice partner with Claude and the research tools. */
export async function runTalkBackend(input: TalkBackendInput): Promise<DelegationResult> {
  let brief: string | null = null
  const start_writing_draft = tool({
    description: input.revising
      ? 'Hand the conversation to the writing step, which writes the new version of the draft. Call only when the writer has clearly said the changes are settled and wants them made now.'
      : 'Hand the conversation to the drafting step. Call only when the writer has clearly said the plan is settled and wants the first draft written now.',
    inputSchema: z.object({
      brief: z
        .string()
        .min(1)
        .max(6000)
        .describe(
          input.revising
            ? 'The changes to make: what to change and where, and sources to use'
            : 'The brief for the draft: angle, audience, key points, outline, and sources to use',
        ),
    }),
    execute: async ({ brief: next }) => {
      brief = next
      return { ok: true }
    },
  })

  const result = await generateText({
    model: input.model,
    instructions: backendInstructions(input.story, input.revising),
    messages: [
      ...input.history,
      {
        role: 'user',
        content: `The voice conversation so far:\n${input.transcript || '(nothing captioned yet)'}\n\nAddress the writer's latest unresolved request.`,
      },
    ],
    tools: { ...input.tools, start_writing_draft },
    stopWhen: isStepCount(8),
    abortSignal: input.signal,
  })

  const speech = result.text.trim() || FALLBACK_SPEECH
  const sources = collectSources(
    result.steps.flatMap((step) => step.toolResults.filter((r) => findsSources(r.toolName)).map((r) => r.output)),
  )
  const notes = sources.length
    ? `${speech}\n\nSources:\n${sources.map((s) => `- ${s.title ? `${s.title}: ` : ''}${s.url}`).join('\n')}`
    : speech
  const finalBrief: string | null = brief
  return { speech, notes, startWriting: finalBrief ? { brief: finalBrief } : undefined }
}

/** Marks messages that came from a voice conversation. */
export interface TalkMessageMetadata {
  source: 'talk'
}

/**
 * The voice conversation as chat messages, so the text chat (and the drafting
 * turn) sees what was said and found. Consecutive lines from the same side are
 * joined; research notes join the partner's side.
 */
export function talkItemsToMessages(items: TranscriptItem[], newId: () => string): UIMessage[] {
  const messages: UIMessage[] = []
  for (const item of items) {
    const role = item.kind === 'speech' ? item.speaker : 'assistant'
    const text = item.kind === 'speech' ? item.text.trim() : `Research notes:\n${item.text}`
    if (!text) continue
    const last = messages[messages.length - 1]
    const lastPart = last?.parts[0]
    if (last && last.role === role && lastPart?.type === 'text') {
      lastPart.text += `\n\n${text}`
      continue
    }
    messages.push({
      id: newId(),
      role,
      metadata: { source: 'talk' } satisfies TalkMessageMetadata,
      parts: [{ type: 'text', text }],
    })
  }
  return messages
}

/** The message that starts the writing turn after a voice conversation: the first draft, or the next version. */
export function handoffMessage(brief: string | null, revising: boolean): string {
  const base = revising
    ? 'We just talked through changes to the draft by voice (the transcript is above and may contain transcription mistakes). The changes are settled: make them now and save a new version of the draft.'
    : 'We just talked this story through by voice (the transcript is above and may contain transcription mistakes). The plan is settled: write the first draft now.'
  return brief ? `${base}\n\nBrief from our conversation:\n${brief}` : base
}
