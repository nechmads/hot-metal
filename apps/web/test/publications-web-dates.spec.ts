import { describe, expect, it } from 'vitest'
import { firstPostDate, parsePostDate, postDateIso } from '../../publications-web/src/lib/dates'
import { formatDate } from '../../publications-web/src/lib/format'

// The legacy blog's CMS returns createdAt/updatedAt as Unix seconds in a string.
const SECONDS = '1771791408' // 2026-02-22T20:16:48Z

describe('legacy blog post dates', () => {
  it('reads Unix seconds given as a digit string, as the CMS sends them', () => {
    expect(parsePostDate(SECONDS)?.toISOString()).toBe('2026-02-22T20:16:48.000Z')
  })

  it('reads seconds and milliseconds as numbers, and ISO strings', () => {
    expect(parsePostDate(1771791408)?.toISOString()).toBe('2026-02-22T20:16:48.000Z')
    expect(parsePostDate(1771791408000)?.toISOString()).toBe('2026-02-22T20:16:48.000Z')
    expect(parsePostDate('2026-02-20T22:38:50.000Z')?.toISOString()).toBe('2026-02-20T22:38:50.000Z')
  })

  it('returns null for anything unreadable instead of an Invalid Date', () => {
    for (const bad of [undefined, null, '', '   ', 'not a date', '2026-13-45']) expect(parsePostDate(bad)).toBeNull()
  })

  it('takes the first readable value, so a missing publishedAt falls back to createdAt', () => {
    expect(firstPostDate(undefined, 'garbage', SECONDS)?.toISOString()).toBe('2026-02-22T20:16:48.000Z')
    expect(firstPostDate(undefined, 'garbage')).toBeNull()
  })

  it('gives ISO 8601 for meta tags and JSON-LD, or undefined', () => {
    expect(postDateIso(undefined, SECONDS)).toBe('2026-02-22T20:16:48.000Z')
    expect(postDateIso(undefined)).toBeUndefined()
  })

  it('formats a readable date and leaves an unreadable one blank', () => {
    expect(formatDate(SECONDS)).toBe('February 22, 2026')
    expect(formatDate('nope')).toBe('')
  })
})
