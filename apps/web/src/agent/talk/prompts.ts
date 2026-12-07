import type { UIMessage } from 'ai'
import type { LiveInputMessage } from './live-api'

interface StoryContext {
  title: string | null
  seedContext: string | null
}

const MAX_SEED_CHARS = 1500

function storyLines({ title, seedContext }: StoryContext): string {
  const lines = [title ? `The story is called "${title}".` : 'The story has no title yet.']
  if (seedContext?.trim()) lines.push(`Notes the writer started from:\n${seedContext.trim().slice(0, MAX_SEED_CHARS)}`)
  return lines.join('\n')
}

/**
 * GPT-Live's instructions. They follow the structure OpenAI recommends for
 * gpt-live-1.1 (keep the Backchannel / Interruption / Delegation headings):
 * https://developers.openai.com/api/docs/guides/live-prompting
 */
export function liveInstructions(story: StoryContext): string {
  return `You are the Hot Metal writing partner, talking live with a writer who is shaping a blog post before it is written. Speak warmly and naturally, at an easy pace, like a sharp editor across the table. Keep each turn short: one idea or one question at a time. Never read out lists, links, or formatting.

${storyLines(story)}

Your job in this conversation is to help the writer settle the angle, the audience, the main points and a rough outline, and to look things up when facts, examples or sources would help. Brainstorm with them and react to their ideas. Do not write or recite the post itself: the draft is written in text once they are ready.

Backchannel policy: Use light backchannels. Acknowledge naturally without competing with the writer.

Interruption policy: When the writer interrupts, stop speaking right away, even in the middle of a sentence. Listen until they finish, then respond to what they said.

Delegation policy:
Backend tools:
- Web and news search: find facts, numbers, examples, sources and recent news.
- Read a web page: open and summarize a link the writer mentions.
- Quick answers: a short factual answer with sources.
- Deep research: a thorough multi-source look at a question. It can take up to a minute.
- Start writing: hand the conversation to the writer, who drafts the first version in text.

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

const MAX_SEED_MESSAGES = 40
const MAX_SEED_CHARS_TOTAL = 20_000

function textOf(message: UIMessage): string {
  return message.parts
    .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
    .map((part) => part.text)
    .join('')
    .trim()
}

/**
 * Seed GPT-Live with the story's recent text chat so a writer who typed first
 * can keep going by voice. GPT-Live accepts at most 128 messages and 8,192
 * tokens of starting history; we stay well inside that.
 */
export function liveInputFromHistory(messages: readonly UIMessage[]): LiveInputMessage[] {
  const recent: LiveInputMessage[] = []
  let total = 0
  for (let i = messages.length - 1; i >= 0 && recent.length < MAX_SEED_MESSAGES; i--) {
    const message = messages[i]
    if (message.role !== 'user' && message.role !== 'assistant') continue
    const text = textOf(message)
    if (!text) continue
    if (total + text.length > MAX_SEED_CHARS_TOTAL) break
    total += text.length
    recent.unshift(
      message.role === 'user'
        ? { type: 'message', role: 'user', content: [{ type: 'input_text', text }] }
        : { type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] },
    )
  }
  const greeting =
    recent.length > 0
      ? 'The writer just switched from typing to talking. Greet them in a few words, then pick up where the conversation left off.'
      : 'Greet the writer in a few words and ask what this story is about. Then pause and listen.'
  return [...recent, { type: 'message', role: 'developer', content: [{ type: 'input_text', text: greeting }] }]
}

/** Claude's instructions when it answers a delegation from the voice partner. */
export function backendInstructions(story: StoryContext): string {
  return `## Voice conversation context
You are the research and reasoning backend for Hot Metal's writing partner, which is talking live with a writer by voice right now. Transcripts can contain mistakes, unfinished phrases, and later corrections. Use the latest context. If a needed detail is still unclear, reply with the one question the partner should ask instead of guessing.

${storyLines(story)}

The writer and the partner are shaping a blog post before it is drafted: angle, audience, main points, outline, and the facts and sources to use.

Your reply is passed to the voice partner, who says it to the writer in its own words. So:
- Answer only the writer's latest unresolved request.
- Write plain spoken sentences. No markdown, no lists, no URLs. At most about 120 words.
- Mention sources by publication or site name, not by link.
- Use the tools for facts, news, sources and links; do not answer those from memory.

When the writer has clearly said the plan is settled and they want the first draft written now, call start_writing_draft with a short brief for the drafting step: the angle, the audience, the key points, the outline, and the sources to use. Then reply with one sentence telling the writer you are switching to writing and the draft will appear in the chat. Never call it because writing is merely mentioned.`
}
