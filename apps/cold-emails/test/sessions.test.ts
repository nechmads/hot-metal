import { describe, expect, it } from 'vitest'
import type { SessionState } from '../shared/contract'
import { browser, EMAIL, env, request, run, SITE } from './browser'

describe('a review', () => {
  it('asks each reviewer, scores them itself, then asks the Council', async () => {
    const state = await run(browser(), request())
    expect(state).toMatchObject({ status: 'done', mode: 'review', mine: true, usage: null, before: null })
    const [braun, ogilvy] = state.reviews
    // One high rule failed out of the rulebook: the score is arithmetic on the file's own weights.
    expect(braun).toMatchObject({ reviewer: 'braun', status: 'done', skillVersion: '1.0 · 2027-01-01', model: 'anthropic:claude-opus-5-6' })
    expect(braun!.result).toMatchObject({ email: null, coverage: { assessed: 15, total: 15, provisional: false } })
    expect(braun!.result!.ruleResults).toHaveLength(15)
    expect(braun!.result!.findings).toMatchObject([{ excerpt: 'Hello there,' }, { excerpt: '' }])
    expect(state.score).toBe(Math.round((braun!.result!.score! + ogilvy!.result!.score!) / 2))
    expect(state.council!.result).toMatchObject({ score: state.score, email: null, testVariant: null })
    expect(state.council!.result!.priorityChanges).toMatchObject([{ excerpt: 'Hello there,', ruleIds: ['BR-01'] }, { excerpt: '' }])
    expect(state.council!.result!.tradeoffs).toHaveLength(1)
    expect(state.council!.result!.tradeoffs[0]!.positions.map(({ reviewer }) => reviewer)).toEqual(['braun', 'ogilvy'])
  })

  it('tells the visitor once, with nothing of theirs in the email', async () => {
    const state = await run(browser(), request({ contactEmail: 'once@example.com' }))
    const sent = (await env.NOTIFICATIONS.sent()).filter(({ email }) => email === 'once@example.com')
    expect(sent).toEqual([{ email: 'once@example.com', url: `${SITE}/s/${state.token}`, score: state.score, finished: true }])
  })

  it('goes on without a reviewer who fails, and says so', async () => {
    const state = await run(browser(), request({ brief: { email: { subject: '', body: 'FAIL braun and GARBLE ogilvy' } }, reviewers: ['braun', 'ogilvy', 'schwartz'] }))
    expect(state.status).toBe('done')
    expect(state.reviews.map(({ status }) => status)).toEqual(['failed', 'failed', 'done'])
    expect(state.council!.status).toBe('done')
    expect(state.score).toBe(state.reviews[2]!.result!.score)
    expect(JSON.stringify(state)).not.toContain('scripted failure')
  })

  it('keeps the reviews when only the Council fails', async () => {
    const state = await run(browser(), request({ brief: { email: { subject: '', body: 'FAIL council' } } }))
    expect([state.status, state.council!.status]).toEqual(['done', 'failed'])
    expect(state.score).not.toBeNull()
  })

  it('fails when nobody finishes', async () => {
    const state = await run(browser(), request({ reviewers: ['braun'], brief: { email: { subject: '', body: 'FAIL braun' } } }))
    expect([state.status, state.council!.status]).toEqual(['failed', 'failed'])
    expect((await env.NOTIFICATIONS.sent()).filter(({ url }) => url.endsWith(state.token))).toMatchObject([{ finished: false, score: null }])
  })

  it('can be by one reviewer without the Council', async () => {
    const state = await run(browser(), request({ reviewers: ['schwartz'], council: false }))
    expect(state).toMatchObject({ status: 'done', council: null, score: state.reviews[0]!.result!.score })
  })
})

describe('writing', () => {
  it('returns drafts that pretend nothing, and warns about numbers from nowhere', async () => {
    const state = await run(browser(), request({ mode: 'write', brief: { preferences: { instructions: 'Offer an outline to shop owners', wantVariant: true } } }))
    expect(state.reviews[0]!.result).toMatchObject({ email: { subject: 'Your returns portal' }, alternatives: [{ subject: 'Returns' }] })
    expect(state.reviews[0]!.result!.assumptions.join()).toContain('The number 7 ')
    expect(state.council!.result).toMatchObject({ email: { subject: 'Returns portal' }, alternativeSubjects: ['Two portals'], testVariant: { email: { subject: 'B' } } })
    expect(state.council!.result!.verifyBeforeSending.join()).toContain('The number 42 ')
    expect(await env.DB.prepare('SELECT email FROM leads').all()).toMatchObject({ results: [{ email: 'rae@example.com' }] })
    const { results } = await env.DB.prepare('SELECT source FROM email_versions WHERE session_token = ? ORDER BY source').bind(state.token).all()
    expect(results.map(({ source }) => source)).toEqual(['braun', 'council', 'council_test', 'ogilvy'])
  })

  it('needs something to go on', async () => {
    const response = await browser()('POST', '/api/sessions', request({ mode: 'write', brief: {} }))
    expect([response.status, (await response.json<{ code: string }>()).code]).toEqual([400, 'brief_missing'])
  })
})

describe('a new version of an email', () => {
  it('shows what the first one scored, to its author only', async () => {
    const author = browser()
    const first = await run(author, request())
    const again = { ...request({ brief: { email: { ...EMAIL, body: 'Hello Max,\nBetter now.' } } }), parent: first.token }
    expect((await run(author, again)).before).toEqual({ token: first.token, score: first.score, reviews: first.reviews.map(({ reviewer, result }) => ({ reviewer, score: result!.score })) })
    expect((await run(browser(), again)).before).toBeNull()
  })

  it('does not open the first one to someone it is shared with', async () => {
    const author = browser()
    const first = await run(author, request())
    const second = await run(author, { ...request({ brief: { email: { ...EMAIL, body: 'Better now.' } } }), parent: first.token })
    const shared = await (await browser()('GET', `/api/sessions/${second.token}`)).text()
    expect(shared).not.toContain(first.token)
    expect((JSON.parse(shared) as SessionState).before).toMatchObject({ token: null, score: first.score })
  })
})
