import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import type { AppEnv } from '../src/server'

const agentFetch = vi.fn<(request: Request) => Promise<Response>>()
vi.mock('agents', () => ({ getAgentByName: vi.fn(async () => ({ fetch: agentFetch })) }))
vi.mock('../src/bl/generation', () => ({ authorizeWritingSession: vi.fn(async () => undefined) }))
vi.mock('../src/infrastructure/generation-dependencies', () => ({ createGenerationDependencies: () => ({}) }))
vi.mock('@hotmetal/shared/server', () => ({ createWilsonMiddleware: vi.fn() }))

const { default: talk } = await import('../src/api/talk')
const { TALK_MINUTES_HEADER } = await import('../src/lib/talk-access')

describe('POST /sessions/:id/talk', () => {
  let take: ReturnType<typeof vi.fn>
  let giveBack: ReturnType<typeof vi.fn>

  function call(tier = 'creator', env: Record<string, unknown> = {}) {
    const app = new Hono<AppEnv>()
    app.use('*', async (c, next) => {
      c.set('userId', 'user_1')
      c.set('userTier', tier)
      await next()
    })
    app.route('/api', talk)
    return app.request(
      'https://app.example.com/api/sessions/sess-1/talk',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sdp: 'v=0' }) },
      {
        OPENAI_API_KEY: 'sk-test',
        TALK_ALLOWLIST: '*',
        WRITER_AGENT: {},
        TALK_QUOTA: { idFromName: (n: string) => n, get: () => ({ take, giveBack }) },
        ...env,
      },
    )
  }

  beforeEach(() => {
    agentFetch.mockReset()
    agentFetch.mockResolvedValue(Response.json({ sdp: 'answer', liveSessionId: 'sess_live', maxSeconds: 600 }))
    take = vi.fn(async () => ({ ok: true, used: 1 }))
    giveBack = vi.fn(async () => {})
  })

  it("takes one of the day's calls and passes the plan's minutes to the agent", async () => {
    const res = await call('growth')
    expect(res.status).toBe(200)
    expect(take).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 10)
    expect(agentFetch.mock.calls[0]?.[0].headers.get(TALK_MINUTES_HEADER)).toBe('30')
    expect(giveBack).not.toHaveBeenCalled()
  })

  it("refuses once the day's calls are used, without starting one", async () => {
    take.mockResolvedValue({ ok: false, used: 3 })
    const res = await call()
    expect(res.status).toBe(429)
    expect(((await res.json()) as { error: string }).error).toContain('3 calls')
    expect(agentFetch).not.toHaveBeenCalled()
  })

  it("gives the call back when it didn't start", async () => {
    agentFetch.mockResolvedValue(Response.json({ error: 'The writer is busy.' }, { status: 409 }))
    const res = await call()
    expect(res.status).toBe(409)
    expect(giveBack).toHaveBeenCalledOnce()
  })

  it('gives the call back when the agent fails outright', async () => {
    agentFetch.mockRejectedValue(new Error('Durable Object reset'))
    const res = await call()
    expect(res.status).toBe(500)
    expect(giveBack).toHaveBeenCalledOnce()
  })

  it('counts nothing when Talk is off for the writer', async () => {
    const res = await call('creator', { TALK_ALLOWLIST: 'user_other' })
    expect(res.status).toBe(404)
    expect(take).not.toHaveBeenCalled()
  })
})
