/** What each tool is doing, then what it did. */
const TOOL_TEXT: Record<string, [string, string]> = {
  research_topic: ['Researching', 'Researched the topic'],
  search_web: ['Searching the web', 'Searched the web'],
  search_news: ['Searching the news', 'Searched the news'],
  crawl_url: ['Reading the page', 'Read the page'],
  ask_question: ['Looking it up', 'Looked it up'],
  save_draft: ['Writing the draft', 'Saved a new version'],
  get_current_draft: ['Reading the draft', 'Read the draft'],
  get_draft: ['Reading the draft', 'Read the draft'],
  list_drafts: ['Looking at the versions', 'Looked at the versions'],
  proofread_draft: ['Proofreading', 'Proofread the draft'],
  generate_title: ['Thinking of a title', 'Picked a title'],
  generate_image: ['Making an image', 'Made an image'],
  publish_to_cms: ['Publishing', 'Published'],
}

export type ToolTone = 'running' | 'done' | 'failed' | 'stopped'

/** Our tools catch their own errors and answer `{ success: false }` instead of throwing. */
function reportsFailure(output: unknown): boolean {
  return !!output && typeof output === 'object' && (output as { success?: unknown }).success === false
}

/**
 * The line shown for one tool step. `live` is whether its turn is still
 * running: a step left unfinished by a turn that ended (stopped, or cut off
 * by an error or a restart) is saved that way in the history, and would
 * otherwise spin forever. `output` is the step's result, when it has one: a
 * refused publish or a failed search finishes, but didn't work.
 */
export function toolLine(name: string, state: string, live: boolean, output?: unknown): { text: string; tone: ToolTone } {
  const plain = name.replace(/_/g, ' ')
  const [doing, done] = TOOL_TEXT[name] ?? [plain, plain]
  if (state === 'output-available' && reportsFailure(output)) return { text: `${doing} didn’t work`, tone: 'failed' }
  if (state === 'output-available') return { text: done, tone: 'done' }
  if (state === 'output-error' || state === 'output-denied') return { text: `${doing} didn’t work`, tone: 'failed' }
  if (!live) return { text: `${doing} didn’t finish`, tone: 'stopped' }
  return { text: `${doing}…`, tone: 'running' }
}

/**
 * The reply whose turn is still going, if any. While a reply streams (this
 * tab's, one the server streams from elsewhere such as another tab, Autopilot
 * or an assistant, or one being recovered after a deploy) it is the last reply,
 * even when messages someone sent meanwhile are drawn after it. While this
 * tab's send waits for an answer, only a reply that is the last message counts
 * (a reconnect mid-reply shows as waiting), so an older reply can't come back.
 */
export function liveReplyId(
  messages: readonly { id: string; role: string }[],
  turn: { status: string; serverStreaming: boolean; recovering: boolean },
): string | null {
  if (turn.status === 'streaming' || turn.serverStreaming || turn.recovering) {
    for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === 'assistant') return messages[i].id
    return null
  }
  const last = messages[messages.length - 1]
  return turn.status === 'submitted' && last?.role === 'assistant' ? last.id : null
}
