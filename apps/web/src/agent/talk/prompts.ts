import type { UIMessage } from 'ai'
import type { LiveInputMessage } from './live-api'

export interface StoryContext {
  title: string | null
  seedContext: string | null
  /** The post is live on the writer's blog. */
  published?: boolean
}

/** The story's latest draft, as the voice partner reads it. */
export interface TalkDraft {
  version: number
  title: string | null
  content: string
}

/**
 * GPT-Live's limits are in tokens; we can't run its tokenizer here, so we
 * estimate on the high side: three characters a token for ASCII (English
 * prose averages about four; links, numbers and markdown cost more), and a
 * whole token for every other character (Chinese and Japanese come close to
 * that; Hebrew, Russian and accented text use less).
 */
export function estimateTokens(text: string): number {
  let ascii = 0
  let other = 0
  for (const char of text) {
    if (char.charCodeAt(0) < 128) ascii++
    else other++
  }
  return Math.ceil(ascii / 3) + other
}

/** The longest start of `text` whose estimate fits in `tokens`. */
function clipToTokens(text: string, tokens: number): string {
  let used = 0
  let ascii = 0
  let end = 0
  for (const char of text) {
    if (char.charCodeAt(0) < 128) {
      ascii++
      if (ascii % 3 === 1) used++
    } else used++
    if (used > tokens) break
    end += char.length
  }
  return text.slice(0, end)
}

/** The writer's starting notes, at most this many estimated tokens. */
const MAX_SEED_TOKENS = 400
/** A title, at most this many estimated tokens (titles have no length limit of their own). */
const MAX_TITLE_TOKENS = 100
/**
 * The draft goes in GPT-Live's instructions: capped at 16,384 tokens, but
 * unlike the starting history they survive the condensing GPT-Live does when a
 * long call fills its context. 9,000 estimated tokens is about 27,000
 * characters of English (a post of 4,500 words), and leaves the rest of the
 * instructions (about 1,500 tokens with the notes) well inside the cap in any
 * language. The backend reads anything past it.
 */
const MAX_DRAFT_TOKENS = 9_000

function storyLines({ title, seedContext, published }: StoryContext): string {
  const lines = [title ? `The story is called "${clipToTokens(title, MAX_TITLE_TOKENS)}".` : 'The story has no title yet.']
  if (published)
    lines.push(
      'The post is already published. A new version changes the live post only when the writer updates it with the Update post button.',
    )
  if (seedContext?.trim()) lines.push(`Notes the writer started from:\n${clipToTokens(seedContext.trim(), MAX_SEED_TOKENS)}`)
  return lines.join('\n')
}

function draftBlock(draft: TalkDraft): string {
  const content = draft.content.trim()
  const shown = clipToTokens(content, MAX_DRAFT_TOKENS)
  const body = shown.length < content.length ? `${shown}\n[The draft continues; ask the backend to read the rest.]` : content
  return `The current draft (version ${draft.version}), which the writer can see on their screen:
<draft>
${draft.title ? `Title: ${clipToTokens(draft.title, MAX_TITLE_TOKENS)}\n\n` : ''}${body}
</draft>`
}

const BACKCHANNEL = `Backchannel policy: Use light backchannels. Acknowledge naturally without competing with the writer.

Interruption policy: When the writer interrupts, stop speaking right away, even in the middle of a sentence. Listen until they finish, then respond to what they said.`

/**
 * GPT-Live's instructions. They follow the structure OpenAI recommends for
 * gpt-live-1.1 (keep the Backchannel / Interruption / Delegation headings):
 * https://developers.openai.com/api/docs/guides/live-prompting
 */
export function liveInstructions(story: StoryContext, draft: TalkDraft | null): string {
  return draft ? revisionInstructions(story, draft) : planningInstructions(story)
}

/** Before the first draft: shape the post and look things up. */
function planningInstructions(story: StoryContext): string {
  return `You are the Hot Metal writing partner, talking live with a writer who is shaping a blog post before it is written. Speak warmly and naturally, at an easy pace, like a sharp editor across the table. Keep each turn short: one idea or one question at a time. Never read out lists, links, or formatting.

${storyLines(story)}

Your job in this conversation is to help the writer settle the angle, the audience, the main points and a rough outline, and to look things up when facts, examples or sources would help. Brainstorm with them and react to their ideas. Do not write or recite the post itself: the draft is written in text once they are ready.

${BACKCHANNEL}

Delegation policy:
Backend tools:
- Web and news search: find facts, numbers, examples, sources and recent news.
- Read a web page: open and summarize a link the writer mentions.
- Quick answers: a short factual answer with sources.
- Deep research: a thorough multi-source look at a question. It can take up to a minute.
- Start writing: hand the conversation to the text chat, which drafts the first version.

Delegate to the backend when:
- The writer asks for facts, numbers, sources, news or examples, or anything you would have to look up.
- The writer asks you to read or check a link.
- The writer says the plan is settled and wants the first draft written now.
- A correction changes the work already requested.

Do not delegate when:
- You are brainstorming, asking questions, or reacting to ideas already in the conversation.
- You can answer from the conversation or a result you already have.
- You need a brief clarification.

When you delegate a lookup, say something short such as "Give me a minute to look that up," then keep talking with the writer or wait. Delegate to the backend before giving an answer that depends on backend work. Do not guess the result while waiting. Never say the draft is written; the backend starts the writing.`
}

/**
 * After a draft: talk through what to change, until the next version is
 * written. The draft comes last, so the policies above it can never be the
 * part that doesn't fit.
 */
function revisionInstructions(story: StoryContext, draft: TalkDraft): string {
  return `You are the Hot Metal writing partner, talking live with a writer about the draft of their blog post. Speak warmly and naturally, at an easy pace, like a sharp editor across the table. Keep each turn short: one idea or one question at a time. Never read out lists, links, or formatting.

${storyLines(story)}

Your job in this conversation is to help the writer decide what to change: what works, what to cut, sharpen or add, the structure, the opening and the ending, and any facts that need checking or support. The draft is at the end of these instructions. Give honest, specific reactions and point to parts of the draft by what they say. You may quote a sentence or two; never read out the whole draft or long passages, and do not rewrite it aloud: the changes are made in text once the writer is ready.

Agreeing on a change is not a reason to make it now. Keep track of the changes you agree on and keep going. When the writer seems done, sum the changes up in a sentence and ask whether to make them now. Hand off only after they say yes, or when they ask outright for the changes to be made now.

${BACKCHANNEL}

Delegation policy:
Backend tools:
- Web and news search: find facts, numbers, examples, sources and recent news.
- Read a web page: open and summarize a link the writer mentions.
- Quick answers: a short factual answer with sources.
- Deep research: a thorough multi-source look at a question. It can take up to a minute.
- Read the drafts: the latest version, including edits the writer makes during this call, and earlier versions.
- Make the changes: hand the conversation to the text chat, which writes the new version.

Delegate to the backend when:
- The writer asks for facts, numbers, sources, news or examples, or anything you would have to look up.
- The writer asks you to read or check a link.
- The writer says they changed the draft, or asks about an earlier version.
- The writer has confirmed the changes are settled and wants the new version written now.
- A correction changes the work already requested.

Do not delegate when:
- You are reacting to the draft, asking questions, or discussing ideas already in the conversation.
- The writer agrees to a single change while you are still going through the draft.
- You can answer from the conversation, the draft, or a result you already have.
- You need a brief clarification.

When you delegate a lookup, say something short such as "Give me a minute to look that up," then keep talking with the writer or wait. Delegate to the backend before giving an answer that depends on backend work. Do not guess the result while waiting. Never say the changes are made; the backend starts the writing.

${draftBlock(draft)}`
}

/** GPT-Live takes up to 128 starting messages; leave room for the greeting. */
const MAX_SEED_MESSAGES = 120
const MAX_HISTORY_TOKENS = 6_000

function textOf(message: UIMessage): string {
  return message.parts
    .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
    .map((part) => part.text)
    .join('')
    .trim()
}

/**
 * Seed GPT-Live with as much of the story's text chat as it takes, newest
 * first, so the conversation carries on by voice. GPT-Live accepts at most 128
 * messages and 8,192 tokens of starting history; 6,000 estimated tokens stays
 * inside that with room for the greeting and the estimate being off. The
 * backend always gets the whole chat.
 */
export function liveInputFromHistory(messages: readonly UIMessage[], hasDraft: boolean): LiveInputMessage[] {
  const recent: LiveInputMessage[] = []
  let total = 0
  for (let i = messages.length - 1; i >= 0 && recent.length < MAX_SEED_MESSAGES; i--) {
    const message = messages[i]
    if (message.role !== 'user' && message.role !== 'assistant') continue
    const text = textOf(message)
    if (!text) continue
    const tokens = estimateTokens(text)
    if (total + tokens > MAX_HISTORY_TOKENS) break
    total += tokens
    recent.unshift(
      message.role === 'user'
        ? { type: 'message', role: 'user', content: [{ type: 'input_text', text }] }
        : { type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] },
    )
  }
  const greeting =
    recent.length > 0
      ? 'The writer just switched from typing to talking. Greet them in a few words, then pick up where the conversation left off.'
      : hasDraft
        ? 'Greet the writer in a few words, say you have read the draft, and ask what they would like to change. Then pause and listen.'
        : 'Greet the writer in a few words and ask what this story is about. Then pause and listen.'
  return [...recent, { type: 'message', role: 'developer', content: [{ type: 'input_text', text: greeting }] }]
}

/** Claude's instructions when it answers a delegation from the voice partner. */
export function backendInstructions(story: StoryContext, revising: boolean): string {
  const task = revising
    ? `The writer and the partner are talking about the story's draft and deciding what to change. Read the latest draft with get_current_draft whenever the request depends on what it says: the writer may have edited it during the call. Use list_drafts and get_draft for earlier versions.`
    : 'The writer and the partner are shaping a blog post before it is drafted: angle, audience, main points, outline, and the facts and sources to use.'
  const handoff = revising
    ? 'Call start_writing_draft only when the writer has confirmed they are done discussing changes and want the new version written now, or asked outright for the changes to be made now. Agreeing to one change while still going through the draft is not that. Give it a short brief of every change agreed in the conversation: what to change and where, and the sources to use. Then reply with one sentence telling the writer you are switching to writing and the new version will appear in the draft. If they only agreed to a change, reply that you have noted it and ask what else they would change.'
    : 'When the writer has clearly said the plan is settled and they want the first draft written now, call start_writing_draft with a short brief for the drafting step: the angle, the audience, the key points, the outline, and the sources to use. Then reply with one sentence telling the writer you are switching to writing and the draft will appear in the chat. Never call it because writing is merely mentioned.'
  return `## Voice conversation context
You are the research and reasoning backend for Hot Metal's writing partner, which is talking live with a writer by voice right now. Transcripts can contain mistakes, unfinished phrases, and later corrections. Use the latest context. If a needed detail is still unclear, reply with the one question the partner should ask instead of guessing.

${storyLines(story)}

${task}

Your reply is passed to the voice partner, who says it to the writer in its own words. So:
- Answer only the writer's latest unresolved request.
- Write plain spoken sentences. No markdown, no lists, no URLs. At most about 120 words.
- Mention sources by publication or site name, not by link.
- Use the tools for facts, news, sources and links; do not answer those from memory.

${handoff}`
}
