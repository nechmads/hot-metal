import { describe, expect, it } from 'vitest'
import { emptyBrief, restoreDraft, tooLong, typedEarly } from '../src/lib/draft'
import { doable } from '../worker/ai/check'

describe('a kept draft', () => {
  const sender = { ...emptyBrief().sender, name: 'Rae' }
  const kept = { brief: { ...emptyBrief(), email: { subject: 'Old', body: 'Old.' }, sender } }

  it('gives way to an email pasted before the script arrived, subject and all', () => {
    Object.assign(typedEarly, { subject: '', body: 'Hi Max,\n\nMine.' })
    const restored = restoreDraft({ mode: 'write', ...kept })
    Object.assign(typedEarly, { subject: '', body: '' })
    expect(restored.mode).toBe('rewrite')
    expect(restored.brief.email).toEqual({ subject: '', body: 'Hi Max,\n\nMine.' })
    expect(restored.brief.sender.name).toBe('Rae')
  })

  it('opens as one of the two things the page offers', () => {
    expect(restoreDraft({ mode: 'review', ...kept }).mode).toBe('rewrite')
    expect(restoreDraft({ mode: 'write', ...kept }).mode).toBe('write')
  })
})

describe('text that is too long', () => {
  const long = { ...emptyBrief(), email: { subject: '', body: 'x'.repeat(6_001) } }
  it('is said, not cut', () => {
    expect(tooLong('review', long)).toBe('Your email is 6,001 characters long. The reviewers can read 6,000.')
    expect(tooLong('write', long)).toBe('')
    expect(tooLong('review', { ...emptyBrief(), recipient: { ...emptyBrief().recipient, research: 'x'.repeat(4_001) } })).toContain('“Everything else you found” is 4,001')
    expect(tooLong('review', { ...emptyBrief(), sender: { ...emptyBrief().sender, company: 'x'.repeat(1_501) } })).toContain('“Your company”')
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
