/**
 * Turns GPT-Live's caption fragments into a readable transcript.
 *
 * GPT-Live is full duplex and sends caption deltas with only a time range: no
 * turn IDs and no "turn finished" event. We join a speaker's fragments while
 * they keep coming close together, and start a new segment after a pause.
 * Research notes from delegations sit in the same timeline so the writer later
 * sees them where they happened.
 */

export type Speaker = 'user' | 'assistant'

export interface TranscriptSegment {
  kind: 'speech'
  speaker: Speaker
  text: string
  startMs: number
  endMs: number
}

export interface TranscriptNote {
  kind: 'note'
  text: string
  /** Where on the session timeline the delegation started. */
  atMs: number
}

export type TranscriptItem = TranscriptSegment | TranscriptNote

/** A pause longer than this starts a new segment for the same speaker. */
export const SEGMENT_GAP_MS = 1200

export class TranscriptLedger {
  private readonly segments: TranscriptSegment[] = []
  private readonly notes: TranscriptNote[] = []

  add(speaker: Speaker, delta: string, startMs: number, endMs: number): void {
    if (!delta) return
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const segment = this.segments[i]
      if (segment.speaker !== speaker) continue
      if (startMs - segment.endMs <= SEGMENT_GAP_MS) {
        // Fragments are appended exactly as received: they carry their own spacing.
        segment.text += delta
        segment.endMs = Math.max(segment.endMs, endMs)
        return
      }
      break
    }
    this.segments.push({ kind: 'speech', speaker, text: delta, startMs, endMs })
  }

  addNote(text: string, atMs: number): void {
    if (text.trim()) this.notes.push({ kind: 'note', text: text.trim(), atMs })
  }

  /** Everything said or found, in timeline order. Empty speech is dropped. */
  items(): TranscriptItem[] {
    const at = (item: TranscriptItem) => (item.kind === 'speech' ? item.startMs : item.atMs)
    return [...this.segments.filter((s) => s.text.trim()), ...this.notes].sort((a, b) => at(a) - at(b))
  }

  hasSpeech(): boolean {
    return this.segments.some((s) => s.speaker === 'user' && s.text.trim())
  }

  /** Spoken lines only, as `[12.3s] writer: …`, for the research backend. */
  formatForBackend(): string {
    return this.items()
      .filter((item): item is TranscriptSegment => item.kind === 'speech')
      .map((s) => `[${(s.startMs / 1000).toFixed(1)}s] ${s.speaker === 'user' ? 'writer' : 'partner'}: ${s.text.trim()}`)
      .join('\n')
  }
}

/**
 * Split text into pieces of at most `maxBytes` UTF-8 bytes, breaking after
 * sentences where possible. GPT-Live accepts at most 500 tokens per append;
 * OpenAI's own sample keeps each append under 400 bytes to stay well clear.
 */
export function chunkForAppend(text: string, maxBytes = 400): string[] {
  const encoder = new TextEncoder()
  const size = (s: string) => encoder.encode(s).length
  const sentences = text.trim().match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? []
  const chunks: string[] = []
  let current = ''
  const flush = () => {
    if (current.trim()) chunks.push(current.trim())
    current = ''
  }
  for (const sentence of sentences) {
    if (size(current + sentence) <= maxBytes) {
      current += sentence
      continue
    }
    flush()
    if (size(sentence) <= maxBytes) {
      current = sentence
      continue
    }
    // A single sentence that is too long: break it between words.
    for (const word of sentence.split(/(\s+)/)) {
      if (size(current + word) > maxBytes) flush()
      // A single "word" longer than the limit (a pasted URL, say) is cut by characters.
      let rest = word
      while (size(rest) > maxBytes) {
        let cut = rest.length
        while (size(rest.slice(0, cut)) > maxBytes) cut--
        chunks.push(rest.slice(0, cut))
        rest = rest.slice(cut)
      }
      current += rest
    }
  }
  flush()
  return chunks
}
