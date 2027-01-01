import { describe, expect, it } from 'vitest'
import { emptyBrief, examples, restoreDraft, tooLong, typedEarly, withEmail, withoutExample } from '../src/lib/draft'
import { doable } from '../worker/ai/check'

describe('an example', () => {
  const { email, instructions } = examples.bad
  const brief = { ...emptyBrief(), email, preferences: { ...emptyBrief().preferences, instructions, touch: 'first' as const } }

  it('keeps its facts while it is being edited', () => {
    expect(withEmail(brief, { ...email, body: email.body.replace('10x their revenue', 'work faster') }).preferences.instructions).toBe(instructions)
  })

  it('takes its facts along when another email replaces it, or when writing starts', () => {
    for (const next of [withEmail(brief, { subject: '', body: '' }), withEmail(brief, { subject: 'Mine', body: 'Hi Dana,\n\nSomething of my own.\n\nBest,\nSam' }), withoutExample(brief)]) {
      expect(next.preferences).toMatchObject({ instructions: '', touch: '' })
    }
  })

  it('does not attach them to an email pasted before the script arrived', () => {
    Object.assign(typedEarly, { subject: '', body: 'Hi Max,\n\nMine.' })
    const restored = restoreDraft({ mode: 'rewrite', brief })
    Object.assign(typedEarly, { subject: '', body: '' })
    expect(restored.brief.email).toEqual({ subject: '', body: 'Hi Max,\n\nMine.' })
    expect(restored.brief.preferences.instructions).toBe('')
    expect(restoreDraft({ mode: 'rewrite', brief }).brief.preferences.instructions).toBe(instructions)
  })

  it('leaves the visitor’s own notes alone', () => {
    const own = { ...brief, preferences: { ...brief.preferences, instructions: 'Mine' } }
    expect(withEmail(own, { subject: '', body: '' }).preferences.instructions).toBe('Mine')
    expect(withoutExample(own)).toBe(own)
  })
})

describe('text that is too long', () => {
  const long = { ...emptyBrief(), email: { subject: '', body: 'x'.repeat(6_001) } }
  it('is said, not cut', () => {
    expect(tooLong('review', long)).toBe('Your email is 6,001 characters long. The reviewers can read 6,000.')
    expect(tooLong('write', long)).toBe('')
    expect(tooLong('review', { ...emptyBrief(), recipient: { ...emptyBrief().recipient, research: 'x'.repeat(4_001) } })).toContain('“Everything else you found” is 4,001')
    expect(tooLong('review', emptyBrief())).toBe('')
  })

  it('does not lose the rest of a kept draft', () => {
    const kept = restoreDraft({ mode: 'review', brief: { ...long, sender: { ...long.sender, name: 'Rae' } } })
    expect(kept.brief.email.body).toHaveLength(6_001)
    expect(kept.brief.sender.name).toBe('Rae')
  })
})

it('offers a suggestion only as what it can be done as', () => {
  expect(doable('replace', 'old', 'new')).toEqual({ action: 'replace', replacement: 'new' })
  expect(doable('cut', 'old', 'new')).toEqual({ action: 'cut', replacement: '' })
  // No words to put there, or none to cut: the sender has to do it.
  expect(doable('replace', 'old', '')).toEqual({ action: 'ask', replacement: '' })
  expect(doable('cut', '', '')).toEqual({ action: 'ask', replacement: '' })
  expect(doable('ask', 'old', 'made up')).toEqual({ action: 'ask', replacement: '' })
})
