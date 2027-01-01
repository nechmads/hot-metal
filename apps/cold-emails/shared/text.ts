/** Finding quoted words in an email, whatever its quotes, dashes and line breaks look like. */

export interface Span {
  start: number
  end: number
}

const same: Record<string, string> = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '\u00a0': ' ' }

/** The text with runs of white space as one space and typographic marks as plain ones, and where each character came from. */
function plain(text: string): { text: string; at: number[] } {
  let out = ''
  const at: number[] = []
  for (let i = 0; i < text.length; i++) {
    let char = same[text[i]!] ?? text[i]!
    if (/\s/.test(char)) char = ' '
    if (char === ' ' && out.endsWith(' ')) continue
    out += char
    at.push(i)
  }
  return { text: out, at }
}

/** Where `quote` stands in `text`, or null when it doesn't. An exact match wins over one that differs in case. */
export function findQuote(text: string, quote: string): Span | null {
  const needle = plain(quote.trim()).text
  if (needle === '') return null
  const hay = plain(text)
  let index = hay.text.indexOf(needle)
  // Lower-casing can change a string's length ("İ"), and then the positions would be wrong.
  const [lowHay, lowNeedle] = [hay.text.toLowerCase(), needle.toLowerCase()]
  if (index < 0 && lowHay.length === hay.text.length) index = lowHay.indexOf(lowNeedle)
  if (index < 0) return null
  return { start: hay.at[index]!, end: hay.at[index + needle.length - 1]! + 1 }
}

/** Which part of an email the quoted words are in: the subject when they are all of it, otherwise the body first. */
export function locate(email: { subject: string; body: string }, excerpt: string): (Span & { field: 'subject' | 'body' }) | null {
  const inSubject = findQuote(email.subject, excerpt)
  if (inSubject !== null && inSubject.start === 0 && inSubject.end === email.subject.trimEnd().length) return { ...inSubject, field: 'subject' }
  const inBody = findQuote(email.body, excerpt)
  if (inBody !== null) return { ...inBody, field: 'body' }
  return inSubject === null ? null : { ...inSubject, field: 'subject' }
}

/** `text` with the first `excerpt` replaced, or null when it isn't there. An empty replacement takes the gap with it. */
export function replaceQuote(text: string, excerpt: string, replacement: string): string | null {
  const span = findQuote(text, excerpt)
  if (span === null) return null
  const [before, after] = [text.slice(0, span.start), text.slice(span.end)]
  if (replacement !== '') return before + replacement + after
  return (/(^|\s)$/.test(before) ? before + after.replace(/^[^\S\n]+/, '') : before + after).replace(/\n{3,}/g, '\n\n').trim()
}

export const words = (text: string): number => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length

export interface DiffPart {
  text: string
  kind: 'same' | 'added' | 'removed'
}

/** What changed from `before` to `after`, word by word. */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.match(/\s+|[^\s]+/g) ?? []
  const b = after.match(/\s+|[^\s]+/g) ?? []
  // Longest common run of words. The emails are capped, so the table stays small.
  const width = b.length + 1
  const table = new Uint16Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * width + j] = a[i] === b[j] ? table[(i + 1) * width + j + 1]! + 1 : Math.max(table[(i + 1) * width + j]!, table[i * width + j + 1]!)
    }
  }
  const parts: DiffPart[] = []
  const push = (text: string, kind: DiffPart['kind']) => {
    const last = parts.at(-1)
    if (last?.kind === kind) last.text += text
    else parts.push({ text, kind })
  }
  let [i, j] = [0, 0]
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push(a[i]!, 'same')
      i++
      j++
    } else if (j >= b.length || (i < a.length && table[(i + 1) * width + j]! >= table[i * width + j + 1]!)) push(a[i++]!, 'removed')
    else push(b[j++]!, 'added')
  }
  return parts
}
