import { introspectWorkflow } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'
import type { Me } from '../shared/contract'
import { startReview } from '../worker/db/sessions'
import { browser, EMAIL, env, request, run } from './browser'

describe('what is asked of a request', () => {
  const code = async (body: unknown, headers?: Record<string, string>) => (await (await browser()('POST', '/api/sessions', body, headers)).json<{ code: string }>()).code
  it('is checked before any model is paid for', async () => {
    expect(await code(request({ brief: { email: { subject: 'x', body: ' ' } } }))).toBe('email_missing')
    expect(await code(request({ contactEmail: undefined }))).toBe('contact_missing')
    expect(await code(request({ contactEmail: 'nope' }))).toBe('invalid')
    expect(await code(request({ reviewers: ['braun', 'someone'] }))).toBe('unknown_reviewer')
    expect(await code(request({ brief: { email: EMAIL, recipient: { research: 'x'.repeat(5_000) } } }))).toBe('invalid')
    expect(await code(request(), { Origin: 'https://elsewhere.example' })).toBe('other_site')
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).toEqual({ n: 0 })
  })

  it('starts one session for a double click', async () => {
    const visit = browser()
    const first = await run(visit, request())
    const again = await Promise.all([1, 2].map(async () => (await visit('POST', '/api/sessions', request())).json()))
    expect(again).toEqual([{ token: first.token }, { token: first.token }])

    await using workflows = await introspectWorkflow(env.COUNCIL)
    const other = request({ reviewers: ['schwartz'], council: false })
    const both = await Promise.all([1, 2].map(async () => (await visit('POST', '/api/sessions', other)).json()))
    expect(both[0]).toEqual(both[1])
    const instances = await workflows.get()
    expect(instances).toHaveLength(1)
    await instances[0]!.waitForStatus('complete')
  })

  it('stops at the daily limit, except for the owner', async () => {
    const visit = browser()
    const ask = (n: number) => visit('POST', '/api/sessions', request({ contactEmail: `${n}@example.com`, reviewers: ['braun'], council: false, brief: { email: { subject: '', body: `Email ${n}` } } }))
    await using workflows = await introspectWorkflow(env.COUNCIL)
    for (let n = 0; n < 4; n++) {
      const started = await ask(n)
      expect(started.status).toBe(202)
      // Deleting one doesn't give it back.
      if (n === 0) expect((await visit('DELETE', `/api/sessions/${(await started.json<{ token: string }>()).token}`)).status).toBe(204)
    }
    const refused = await ask(5)
    expect([refused.status, (await refused.json<{ code: string }>()).code]).toEqual([429, 'limit_visitor'])
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).toEqual({ n: 3 })

    expect((await visit('POST', '/api/owner', { key: 'wrong' })).status).toBe(403)
    expect((await visit('POST', '/api/owner', { key: 'the-owner-key' })).status).toBe(204)
    expect((await ask(6)).status).toBe(202)
    for (const instance of (await workflows.get()).slice(1)) await instance.waitForStatus('complete')
  })

  it('counts what failed calls cost, and stops when the budget is spent', async () => {
    const state = await run(browser(), request({ reviewers: ['braun'], council: false, brief: { email: { subject: '', body: 'GARBLE braun' } } }))
    expect(state.status).toBe('failed')
    // Two attempts, each of 100 fresh, 5,000 cached and 1,000 written tokens.
    expect(await env.DB.prepare('SELECT spent_micro_usd AS spent, settled FROM runs').first()).toEqual({ spent: 2 * (400 + 1_000 + 20_000), settled: 1 })
    await env.DB.prepare('UPDATE runs SET spent_micro_usd = 60000000').run()
    const refused = await browser()('POST', '/api/sessions', request())
    expect([refused.status, (await refused.json<{ code: string }>()).code]).toEqual([503, 'limit_everyone'])
  })
})

it('gives one connection only so many new desks a day', async () => {
  const code = async () => (await browser()('POST', '/api/profiles', { kind: 'sender', label: 'Us', data: { name: 'Rae' } }, { 'CF-Connecting-IP': '2001:db8:1:2::9' })).status
  for (let n = 0; n < 20; n++) expect(await code()).toBe(201)
  expect(await code()).toBe(429)
})

it('does not pay again for a review that is done, or whose session was deleted', async () => {
  const visit = browser()
  const { token } = await run(visit, request({ reviewers: ['braun'], council: false }))
  expect(await startReview(env.DB, token, 'braun')).toBe(false)
  await visit('DELETE', `/api/sessions/${token}`)
  expect(await startReview(env.DB, token, 'braun')).toBe(false)
})

describe('saved work', () => {
  it('stays with the browser it was made in', async () => {
    const [mine, theirs] = [browser(), browser()]
    const state = await run(mine, request())
    const profile = { kind: 'sender', label: 'Us', data: { name: 'Rae', offer: 'Reviews' } }
    expect((await mine('POST', '/api/profiles', profile)).status).toBe(201)
    expect((await mine('POST', '/api/profiles', { ...profile, label: 'us', data: { name: 'Rae B' } })).status).toBe(201)

    const me = await (await mine('GET', '/api/me')).json<Me>()
    expect(me).toMatchObject({ contactEmail: 'rae@example.com', owner: false, sessions: [{ token: state.token, subject: 'Returns', score: state.score }], profiles: [{ label: 'us', data: { name: 'Rae B', offer: '' } }] })
    expect(await (await theirs('GET', '/api/me')).json()).toEqual({ contactEmail: null, owner: false, sessions: [], profiles: [] })

    // The link lets anyone read it, but not delete it, and it doesn't say whose it is.
    const shared = await (await theirs('GET', `/api/sessions/${state.token}`)).text()
    expect(JSON.parse(shared).mine).toBe(false)
    expect(shared).not.toContain('rae@example.com')
    expect((await theirs('DELETE', `/api/sessions/${state.token}`)).status).toBe(404)
    expect((await mine('DELETE', `/api/profiles/${me.profiles[0]!.id}`)).status).toBe(204)
    expect((await mine('DELETE', `/api/sessions/${state.token}`)).status).toBe(204)
    expect((await mine('GET', `/api/sessions/${state.token}`)).status).toBe(404)
    expect(await env.DB.prepare('SELECT (SELECT COUNT(*) FROM reviews) + (SELECT COUNT(*) FROM email_versions) AS n').first()).toEqual({ n: 0 })
  })

  it('shows its cost to the owner', async () => {
    const visit = browser()
    await visit('POST', '/api/owner', { key: 'the-owner-key' })
    const state = await run(visit, request({ contactEmail: undefined, reviewers: ['braun'] }))
    // Two calls of 100 fresh, 5,000 cached and 1,000 written tokens, at Opus 5.6's prices.
    expect(state.usage).toEqual({ inputTokens: 10_200, outputTokens: 2_000, cacheReadTokens: 10_000, cacheWriteTokens: 0, costMicroUsd: 2 * (400 + 1_000 + 20_000) })
  })
})

it('shows the rules and the whole skill file', async () => {
  const visit = browser()
  const list = await (await visit('GET', '/api/reviewers')).json<{ id: string; rules: unknown[] }[]>()
  expect(list).toHaveLength(6)
  expect(list[0]!.rules).toHaveLength(15)
  expect(await (await visit('GET', '/api/skills/council')).text()).toContain('Conflict-resolution hierarchy')
  expect((await visit('GET', '/api/skills/nobody')).status).toBe(404)
})
