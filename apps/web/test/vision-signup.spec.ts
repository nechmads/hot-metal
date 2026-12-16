import { Webhook } from 'svix'
import { afterEach, describe, expect, it, vi } from 'vitest'
import webhooks from '../src/api/webhooks'
import { VisionSignup } from '../src/agent/vision-signup'

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(protected ctx: DurableObjectState, protected env: Env) {}
  },
}))

const secret = 'whsec_' + Buffer.alloc(32, 1).toString('base64')
const user = { id: 'user_Example1', created_at: 1760000000000, email_addresses: [{ email_address: 'synthetic@example.test' }] }
const send = (env: Env, seq: number, options: { tamper?: boolean; type?: string } = {}) => {
  const id = `msg_${seq}`
  const now = new Date()
  const body = JSON.stringify({ type: options.type ?? 'user.created', data: user })
  return webhooks.request('/clerk', {
    method: 'POST',
    headers: {
      'svix-id': id, 'svix-timestamp': String(Math.floor(now.getTime() / 1000)),
      'svix-signature': new Webhook(secret).sign(id, now, body),
    },
    body: options.tamper ? body + ' ' : body,
  }, env)
}
const fixture = () => {
  const storage = new Map<string, unknown>()
  const state = { storage: { get: async (key: string) => storage.get(key), put: async (key: string, value: unknown) => { storage.set(key, value) } } } as unknown as DurableObjectState
  const env = {
    CLERK_WEBHOOK_SECRET: secret, VISION_WEBHOOK_SECRET: 'synthetic-token',
    VISION_WEBHOOK_URL: 'https://receiver.example.test/webhook',
    VISION_SIGNUP: { getByName: vi.fn(() => object) },
  } as unknown as Env
  let object = new VisionSignup(state, env)
  return { env, restart: () => { object = new VisionSignup(state, env) } }
}
afterEach(() => vi.unstubAllGlobals())

describe('Hot Metal Clerk signup webhook', () => {
  it('sends only the approved fields and suppresses concurrent and restarted replays', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
    const { env, restart } = fixture()
    expect((await Promise.all([send(env, 1), send(env, 2)])).map(r => r.status)).toEqual([200, 200])
    restart()
    expect((await send(env, 3)).status).toBe(200)
    expect(env.VISION_SIGNUP.getByName).toHaveBeenCalledWith(user.id)
    expect(fetch).toHaveBeenCalledTimes(1)
    const [, req] = fetch.mock.calls[0]
    expect(JSON.parse(req.body)).toEqual({
      product: 'hot_metal', event: 'sign_up', id: user.id,
      occurred_at: new Date(user.created_at).toISOString(),
    })
    expect(req.headers.Authorization).toBe('Bearer synthetic-token')
    expect(req.headers['Idempotency-Key']).toBe('hot_metal:sign_up:user_Example1')
  })

  it('rejects altered signatures, ignores updates, and allows Clerk to retry failed delivery', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 502 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
    const { env } = fixture()
    expect((await send(env, 1, { tamper: true })).status).toBe(400)
    expect((await send(env, 2, { type: 'user.updated' })).status).toBe(200)
    expect(fetch).not.toHaveBeenCalled()
    expect((await send(env, 3)).status).toBe(503)
    expect((await send(env, 4)).status).toBe(200)
    expect((await send(env, 5)).status).toBe(200)
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
