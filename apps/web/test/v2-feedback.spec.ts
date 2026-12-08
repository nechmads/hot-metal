import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  describeWhere,
  feedbackMessage,
  hasFeedback,
  locate,
  parseFeedbackMessage,
  readFeedback,
  shortQuote,
  writeFeedback,
  type FeedbackBatch,
  type FeedbackNote,
} from '../src/v2/pages/write/feedback'

function note(id: string, start: number, excerpt: string, text: string, where = 'Paragraph 1'): FeedbackNote {
  return { id, anchor: { quote: excerpt, start, prefix: '' }, excerpt, where, text }
}

describe('locate', () => {
  const full = 'The cat sat. The dog sat. The cat ran.'

  it('keeps a passage that is still where it was', () => {
    expect(locate(full, { quote: 'The cat', start: 26, prefix: 'sat. ' })).toBe(26)
  })

  it('finds a passage that moved, preferring the copy after the same words', () => {
    const moved = `Intro. ${full}`
    expect(locate(moved, { quote: 'The cat', start: 26, prefix: 'sat. ' })).toBe(33)
    expect(locate(moved, { quote: 'The cat', start: 0, prefix: '' })).toBe(7)
  })

  it('takes the nearest copy when the words before it changed', () => {
    expect(locate(full, { quote: 'The cat', start: 30, prefix: 'zzz' })).toBe(26)
  })

  it('gives null when the passage is gone', () => {
    expect(locate(full, { quote: 'The bird', start: 0, prefix: '' })).toBeNull()
    expect(locate(full, { quote: '', start: 0, prefix: '' })).toBeNull()
  })
})

describe('describeWhere', () => {
  it('names the paragraph and its section', () => {
    expect(describeWhere({ kind: 'text', heading: 'Why  now', index: 2 })).toBe('Paragraph 2 under “Why now”')
    expect(describeWhere({ kind: 'text', heading: null, index: 3 })).toBe('Paragraph 3')
    expect(describeWhere({ kind: 'heading', heading: 'Why now', index: 0 })).toBe('The heading “Why now”')
    expect(describeWhere({ kind: 'item', heading: 'Why now', index: 2 })).toBe('Item 2 of the list under “Why now”')
    expect(describeWhere({ kind: 'item', heading: null, index: 1 })).toBe('Item 1 of the list')
  })
})

describe('shortQuote', () => {
  it('leaves short quotes alone and tidies spaces', () => {
    expect(shortQuote('  a   short\n\n quote ')).toBe('a short\nquote')
  })

  it('keeps the start and end of a long quote', () => {
    const long = Array.from({ length: 120 }, (_, i) => `word${i}`).join(' ')
    const short = shortQuote(long)
    expect(short.length).toBeLessThan(300)
    expect(short.startsWith('word0 word1')).toBe(true)
    expect(short.endsWith('word119')).toBe(true)
    expect(short).toContain(' … ')
  })
})

describe('feedbackMessage / parseFeedbackMessage', () => {
  const batch: FeedbackBatch = {
    version: 3,
    general: 'Too long overall.\n\n\nCut a fifth.',
    notes: [
      note('b', 90, 'second passage', 'Say it plainer.', 'Paragraph 2 under “Why now”'),
      note('a', 10, 'first passage\nacross two paragraphs', 'Make this punchier.\n\nAnd shorter.'),
      note('c', 50, 'empty note', '   '),
    ],
  }

  it('lists notes in draft order, quotes them, and skips empty ones', () => {
    const text = feedbackMessage(batch)
    expect(text).toBe(
      [
        'Feedback on version 3 (2 notes and a note on the whole draft)',
        '1. Paragraph 1\n> first passage\n> across two paragraphs\nMake this punchier.\nAnd shorter.',
        '2. Paragraph 2 under “Why now”\n> second passage\nSay it plainer.',
        'A note on the whole draft:\nToo long overall.\nCut a fifth.',
        'Please make all of these changes in one new version and keep everything else as it is. Each quote is the passage as it reads on the page (without Markdown or link addresses), so match it by its words. Then tell me briefly what you changed for each note.',
      ].join('\n\n'),
    )
  })

  it('says when a newer version exists', () => {
    expect(feedbackMessage(batch, 4)).toContain('I wrote these on version 3; the latest is version 4')
    expect(feedbackMessage(batch, 3)).not.toContain('I wrote these')
  })

  it('works with only a note on the whole draft', () => {
    const text = feedbackMessage({ version: 1, notes: [], general: 'Warmer tone.' })
    expect(text.startsWith('Feedback on version 1 (a note on the whole draft)')).toBe(true)
    expect(text).not.toContain('Each quote')
    expect(parseFeedbackMessage(text)).toEqual({ version: 1, notes: [], general: 'Warmer tone.' })
  })

  it('reads back what it wrote', () => {
    expect(parseFeedbackMessage(feedbackMessage(batch))).toEqual({
      version: 3,
      notes: [
        { where: 'Paragraph 1', quote: 'first passage\nacross two paragraphs', text: 'Make this punchier.\nAnd shorter.' },
        { where: 'Paragraph 2 under “Why now”', quote: 'second passage', text: 'Say it plainer.' },
      ],
      general: 'Too long overall.\nCut a fifth.',
    })
  })

  it('keeps a note whose own lines start like a quote', () => {
    const text = feedbackMessage({ version: 2, general: '', notes: [note('a', 0, 'x', 'Change to:\n> a new line')] })
    expect(parseFeedbackMessage(text)?.notes[0]).toEqual({ where: 'Paragraph 1', quote: 'x', text: 'Change to:\n> a new line' })
  })

  it('ignores messages it did not write', () => {
    expect(parseFeedbackMessage('Feedback on version 2 is that it is great')).toBeNull()
    expect(parseFeedbackMessage('Feedback on version 2\n\n1. Para\nno quote\n\nPlease make all of these changes.')).toBeNull()
    expect(parseFeedbackMessage('Make it shorter')).toBeNull()
  })
})

describe('hasFeedback', () => {
  it('needs a note with text or a note on the whole draft', () => {
    expect(hasFeedback(null)).toBe(false)
    expect(hasFeedback({ version: 1, notes: [note('a', 0, 'x', ' ')], general: ' ' })).toBe(false)
    expect(hasFeedback({ version: 1, notes: [note('a', 0, 'x', 'y')], general: '' })).toBe(true)
    expect(hasFeedback({ version: 1, notes: [], general: 'y' })).toBe(true)
  })
})

describe('readFeedback / writeFeedback', () => {
  let store: Map<string, string>
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('keeps notes per story and forgets them once empty', () => {
    const batch: FeedbackBatch = { version: 2, notes: [note('a', 0, 'x', 'y')], general: '' }
    writeFeedback('s1', batch)
    expect(readFeedback('s1')).toEqual(batch)
    expect(readFeedback('s2')).toBeNull()
    writeFeedback('s1', { ...batch, notes: [] })
    expect(store.size).toBe(0)
  })

  it('drops damaged entries instead of failing', () => {
    store.set('hotmetal:v2:feedback:s1', '{nope')
    expect(readFeedback('s1')).toBeNull()
    store.set('hotmetal:v2:feedback:s1', JSON.stringify({ version: 1, general: '', notes: [{ id: 'a' }, note('b', 0, 'x', 'y')] }))
    expect(readFeedback('s1')?.notes.map((n) => n.id)).toEqual(['b'])
  })

  it('works when storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    })
    expect(readFeedback('s1')).toBeNull()
    expect(() => writeFeedback('s1', null)).not.toThrow()
  })
})
