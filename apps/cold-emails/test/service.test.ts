import type { ColdEmailCouncil, ColdEmailRequest } from '@hotmetal/shared'
import { introspectWorkflow } from 'cloudflare:test'
import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { browser, EMAIL, env, SITE } from './browser'

const service = (exports as unknown as { CouncilService: ColdEmailCouncil }).CouncilService
const ask = (over: Partial<ColdEmailRequest> = {}): ColdEmailRequest => ({ accountId: 'user_1', ...EMAIL, ...over })

/** Starts a review and waits for its workflow to end. */
async function review(request: ColdEmailRequest) {
  await using workflows = await introspectWorkflow(env.COUNCIL)
  await workflows.modifyAll(async (workflow) => void (await workflow.disableRetryDelays()))
  const started = await service.startReview(request)
  if (!started.ok) throw new Error(started.message)
  const atOnce = await service.readReview(request.accountId, started.reviewId)
  for (const instance of await workflows.get()) await instance.waitForStatus('complete')
  return { started, atOnce: atOnce!, done: (await service.readReview(request.accountId, started.reviewId))! }
}

describe('the Council for a Hot Metal account', () => {
  it('returns every reviewer and the Council, without drafts nobody asked for', async () => {
    const { started, atOnce, done } = await review(ask())
    expect(atOnce.reviewers).toHaveLength(6)
    expect(started.url).toBe(`${SITE}/s/${started.reviewId}`)
    expect(done).toMatchObject({ reviewId: started.reviewId, status: 'done', url: started.url, score: expect.any(Number) })
    expect(done.council).toMatchObject({ status: 'done', result: { verdict: 'Almost there.', rewrite: null, priorityChanges: [{ excerpt: 'Hello there,', replacement: 'Hi Max,' }, {}] } })
    expect(done.reviewers.map(({ name }) => name)).toEqual(['Josh Braun', 'Becc Holland', 'Laura Lopuch', 'David Ogilvy', 'Gary Halbert', 'Eugene Schwartz'])
    for (const reviewer of done.reviewers) expect(reviewer).toMatchObject({ status: 'done', score: expect.any(Number), result: { assessment: 'It is short.', rewrite: null } })
  })

  it('adds the rewrites when asked for', async () => {
    const { done } = await review(ask({ rewrite: true }))
    expect(done.council.result!.rewrite).toMatchObject({ subject: 'Returns portal', body: expect.stringContaining('Hi Max,') })
    expect(done.reviewers[0]!.result!.rewrite).toMatchObject({ subject: 'Your returns portal', approach: 'Lead with the question.' })
  })

  it('says who failed and keeps the rest', async () => {
    const { done } = await review(ask({ body: 'FAIL braun' }))
    expect(done.status).toBe('done')
    expect(done.reviewers[0]).toMatchObject({ status: 'failed', score: null, result: null })
    expect(done.reviewers[1]!.status).toBe('done')
  })

  it('passes on what it was told, and keeps no address and sends no email', async () => {
    const before = (await env.NOTIFICATIONS.sent()).length
    const { done } = await review(ask({ offer: 'Returns software', aboutRecipient: 'Runs a shop', goal: 'A call', emailType: 'follow_up', instructions: 'Keep it short' }))
    const row = await env.DB.prepare('SELECT brief, contact_email FROM sessions WHERE token = ?').bind(done.reviewId).first<{ brief: string; contact_email: string | null }>()
    expect(JSON.parse(row!.brief)).toMatchObject({
      sender: { offer: 'Returns software' },
      recipient: { observations: 'Runs a shop' },
      preferences: { objective: 'A call', touch: 'follow_up', instructions: 'Keep it short' },
    })
    expect(row!.contact_email).toBeNull()
    expect(await env.NOTIFICATIONS.sent()).toHaveLength(before)
    expect((await env.DB.prepare('SELECT * FROM leads').all()).results).toEqual([])
  })

  it('belongs to the account, and not to a browser or another account', async () => {
    const { done } = await review(ask())
    expect(await service.readReview('user_2', done.reviewId)).toBeNull()
    await review(ask({ accountId: 'user_2', body: 'Another.' }))
    expect(await service.readReview('user_2', done.reviewId)).toBeNull()
    expect(await service.readReview('user_1', 'nope')).toBeNull()
    const workspace = await env.DB.prepare('SELECT secret_hash FROM workspaces LIMIT 1').first<{ secret_hash: string }>()
    expect(workspace!.secret_hash).not.toContain('user_')
    const me = await browser()('GET', '/api/me', undefined, { Cookie: `council_desk=${workspace!.secret_hash}` })
    expect(await me.json()).toMatchObject({ sessions: [] })
  })

  it('shows the email and the result to whoever has the link, but not the private context', async () => {
    const { done } = await review(ask({ offer: 'Secret offer', aboutRecipient: 'Secret note', instructions: 'Secret wish' }))
    const page = await (await browser()('GET', `/api/sessions/${done.reviewId}`)).text()
    expect(page).not.toContain('Secret')
    expect(JSON.parse(page)).toMatchObject({ status: 'done', mine: false, brief: { email: EMAIL }, council: { result: { verdict: 'Almost there.' } } })
  })

  it('returns the same review for the same request', async () => {
    const { started } = await review(ask())
    expect(await service.startReview(ask())).toEqual(started)
  })

  it('refuses what it cannot review, in words an assistant can act on', async () => {
    expect(await service.startReview(ask({ body: '  ' }))).toEqual({ ok: false, reason: 'invalid', message: 'body is the email to review, and is empty' })
    const long = { offer: 'x'.repeat(4_000), aboutRecipient: 'x'.repeat(4_000), instructions: 'x'.repeat(4_000), goal: 'x'.repeat(1_500) }
    expect(await service.startReview(ask({ ...long, body: 'x'.repeat(6_000), subject: 'x'.repeat(300) }))).toMatchObject({ ok: false, reason: 'too_long', message: expect.stringContaining('aboutRecipient') })
    expect(await service.startReview(ask({ body: 'x'.repeat(6_001) }))).toEqual({ ok: false, reason: 'invalid', message: 'body can have 6,000 characters at most' })
  })

  it('has a daily limit per account', async () => {
    await using workflows = await introspectWorkflow(env.COUNCIL)
    for (const body of ['One', 'Two', 'Three']) expect(await service.startReview(ask({ body }))).toMatchObject({ ok: true })
    expect(await service.startReview(ask({ body: 'Four' }))).toEqual({ ok: false, reason: 'daily_limit', message: "This account has used today's 3 reviews. Try again tomorrow." })
    expect(await service.startReview(ask({ body: 'Four', accountId: 'user_2' }))).toMatchObject({ ok: true })
    for (const instance of await workflows.get()) await instance.waitForStatus('complete')
  })
})
