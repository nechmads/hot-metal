import { describe, expect, it } from 'vitest'
import { cleanAlt } from '../src/lib/writing/create-inline-image-prompt'
import { draftImages } from '../src/lib/draft-images'

describe('cleanAlt', () => {
  it('makes one short line that can’t break an image’s Markdown', () => {
    expect(cleanAlt('  "A [three] stage\\ pipeline,\n\nleft to right"  ')).toBe('A three stage pipeline, left to right')
    const long = cleanAlt('word '.repeat(60))
    expect(long.length).toBeLessThanOrEqual(125)
    expect(long.endsWith('…')).toBe(true)
    const alt = cleanAlt('Odd ] alt [ with \\ marks')
    expect(draftImages(`![${alt}](https://i/x.png)`)).toHaveLength(1)
  })
})
