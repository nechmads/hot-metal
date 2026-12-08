/**
 * Feedback on a draft: notes tied to passages the writer selected, plus one
 * note on the whole draft, sent to the writing partner as a single message.
 *
 * Everything here is plain logic (no DOM), so it can be tested on its own.
 * The writing room's feedback layer (`DraftFeedback.tsx`) turns selections
 * into anchors and anchors back into highlighted ranges.
 */

/**
 * Where a note points. `quote` is the selected text exactly as the page's
 * text nodes hold it, and `start` is its offset in all of the draft's text.
 * `prefix` is the text just before it, to tell repeated phrases apart.
 */
export interface FeedbackAnchor {
  quote: string
  start: number
  prefix: string
}

export interface FeedbackNote {
  id: string
  anchor: FeedbackAnchor
  /** The selected text as the writer saw it (line breaks between blocks kept). */
  excerpt: string
  /** Where it is, said the way a person would: "Paragraph 2 under “Why now”". */
  where: string
  text: string
}

/** The notes being written for one version of the draft. */
export interface FeedbackBatch {
  version: number
  notes: FeedbackNote[]
  general: string
}

/** How much text before a quote is kept to find it again. */
export const PREFIX_CHARS = 32

const HEADER = /^Feedback on version (\d+)\b[^\n]*$/
const GENERAL_LABEL = 'A note on the whole draft:'
const FOOTER_START = 'Please make all of these changes'
/** Longer quotes are shortened to their start and end in the message. */
const MAX_QUOTE = 280

/** Collapses runs of spaces, trims each line and drops empty ones. */
export function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

/** A quote short enough for a message: long ones keep their first and last words. */
export function shortQuote(excerpt: string): string {
  const text = tidy(excerpt)
  if (text.length <= MAX_QUOTE) return text
  const head = text.slice(0, 170).replace(/\s+\S*$/, '')
  const tail = text.slice(-90).replace(/^\S*\s+/, '')
  return `${head} … ${tail}`
}

/**
 * Says where a passage is. `heading` is the section heading above it (null
 * before the first heading). For text, `index` counts paragraphs from that
 * heading (or from the top), starting at 1; a whole list or quote counts as
 * one. For a list item, `index` is the item's place in its list.
 */
export function describeWhere(block: { kind: 'heading' | 'text' | 'item'; heading: string | null; index: number }): string {
  const heading = block.heading ? tidy(block.heading).replace(/\n/g, ' ') : null
  if (block.kind === 'heading') return heading ? `The heading “${heading}”` : 'A heading'
  const under = heading ? ` under “${heading}”` : ''
  if (block.kind === 'item') return `Item ${block.index} of the list${under}`
  return `Paragraph ${block.index}${under}`
}

/**
 * Finds a note's passage in the draft's text, which may have changed since
 * the note was written. Prefers the same place, then the same phrase after the
 * same words, then the nearest copy of the phrase. null when it's gone.
 */
export function locate(full: string, anchor: FeedbackAnchor): number | null {
  const { quote, start, prefix } = anchor
  if (!quote) return null
  if (full.startsWith(quote, start)) return start
  const hits: number[] = []
  for (let at = full.indexOf(quote); at !== -1; at = full.indexOf(quote, at + 1)) hits.push(at)
  if (!hits.length) return null
  const nearest = (list: number[]) => list.reduce((a, b) => (Math.abs(b - start) < Math.abs(a - start) ? b : a))
  const samePrefix = prefix ? hits.filter((at) => full.slice(Math.max(0, at - prefix.length), at) === prefix) : []
  return nearest(samePrefix.length ? samePrefix : hits)
}

/** Notes in the order their passages appear in the draft. */
export function inOrder(notes: FeedbackNote[]): FeedbackNote[] {
  return [...notes].sort((a, b) => a.anchor.start - b.anchor.start)
}

/** True when there's something to send. */
export function hasFeedback(batch: FeedbackBatch | null): batch is FeedbackBatch {
  return !!batch && (batch.notes.some((n) => n.text.trim()) || !!batch.general.trim())
}

/**
 * The message the writing partner gets. Each note says where its passage is,
 * quotes it, and gives the writer's note; then the note on the whole draft.
 * `latest` is the newest version when it's newer than the one the notes were
 * written on.
 */
export function feedbackMessage(batch: FeedbackBatch, latest?: number): string {
  const notes = inOrder(batch.notes).filter((n) => n.text.trim())
  const general = tidy(batch.general)
  const count = notes.length
  const parts: string[] = []
  const what =
    count && general
      ? `${count} note${count === 1 ? '' : 's'} and a note on the whole draft`
      : count
        ? `${count} note${count === 1 ? '' : 's'}`
        : 'a note on the whole draft'
  parts.push(`Feedback on version ${batch.version} (${what})`)
  notes.forEach((note, i) => {
    const quote = shortQuote(note.excerpt)
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')
    parts.push(`${i + 1}. ${note.where}\n${quote}\n${tidy(note.text)}`)
  })
  if (general) parts.push(`${GENERAL_LABEL}\n${general}`)
  const footer = [
    `${FOOTER_START} in one new version and keep everything else as it is.`,
    count ? 'Each quote is the passage as it reads on the page (without Markdown or link addresses), so match it by its words.' : '',
    latest && latest > batch.version
      ? `I wrote these on version ${batch.version}; the latest is version ${latest}, so find each quote there.`
      : '',
    count ? 'Then tell me briefly what you changed for each note.' : 'Then tell me briefly what you changed.',
  ]
  parts.push(footer.filter(Boolean).join(' '))
  return parts.join('\n\n')
}

export interface ParsedFeedback {
  version: number
  notes: { where: string; quote: string; text: string }[]
  general: string | null
}

/**
 * Reads a message `feedbackMessage` wrote, so the conversation can show it as
 * a card. Anything else (including a message the writer typed that happens to
 * start the same way but doesn't follow the format) gives null.
 */
export function parseFeedbackMessage(message: string): ParsedFeedback | null {
  const blocks = message.trim().split(/\n\n/)
  const header = HEADER.exec(blocks[0] ?? '')
  const footer = blocks[blocks.length - 1] ?? ''
  if (!header || blocks.length < 3 || !footer.startsWith(FOOTER_START)) return null
  const notes: ParsedFeedback['notes'] = []
  let general: string | null = null
  for (const block of blocks.slice(1, -1)) {
    if (block.startsWith(`${GENERAL_LABEL}\n`)) {
      general = block.slice(GENERAL_LABEL.length + 1)
      continue
    }
    const lines = block.split('\n')
    const head = /^(\d+)\. (.+)$/.exec(lines[0])
    if (!head || Number(head[1]) !== notes.length + 1) return null
    // The quote is the run of "> " lines right under the heading; the note follows.
    let end = 1
    while (end < lines.length && lines[end].startsWith('> ')) end++
    const quote = lines.slice(1, end)
    const text = lines.slice(end)
    if (!quote.length || !text.length) return null
    notes.push({ where: head[2], quote: quote.map((l) => l.slice(2)).join('\n'), text: text.join('\n') })
  }
  if (!notes.length && !general) return null
  return { version: Number(header[1]), notes, general }
}

const KEY = (sessionId: string) => `hotmetal:v2:feedback:${sessionId}`

function isNote(value: unknown): value is FeedbackNote {
  const n = value as FeedbackNote
  return (
    !!n &&
    typeof n.id === 'string' &&
    typeof n.text === 'string' &&
    typeof n.excerpt === 'string' &&
    typeof n.where === 'string' &&
    !!n.anchor &&
    typeof n.anchor.quote === 'string' &&
    typeof n.anchor.start === 'number' &&
    typeof n.anchor.prefix === 'string'
  )
}

/** Notes not sent yet survive a reload (kept on this device only). */
export function readFeedback(sessionId: string): FeedbackBatch | null {
  try {
    const raw = localStorage.getItem(KEY(sessionId))
    if (!raw) return null
    const batch = JSON.parse(raw) as FeedbackBatch
    if (!batch || typeof batch.version !== 'number' || typeof batch.general !== 'string' || !Array.isArray(batch.notes))
      return null
    return { version: batch.version, general: batch.general, notes: batch.notes.filter(isNote) }
  } catch {
    return null
  }
}

/** Saves the notes, or forgets them when there's nothing left (null or empty). */
export function writeFeedback(sessionId: string, batch: FeedbackBatch | null): void {
  try {
    if (batch && (batch.notes.length || batch.general.trim())) localStorage.setItem(KEY(sessionId), JSON.stringify(batch))
    else localStorage.removeItem(KEY(sessionId))
  } catch {
    // Private mode or a full store: the notes still work, they just won't survive a reload.
  }
}
