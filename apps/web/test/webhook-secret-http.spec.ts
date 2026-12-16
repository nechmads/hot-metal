import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import type { AppEnv } from '../src/server'
import apiKeys from '../src/api/api-keys'

function app(userId = 'user_1') {
  const env = {
    DAL: {
      getOrCreateWebhookSecret: vi.fn(async (id: string) => (id === 'user_1' ? 'whsec_current' : null)),
      rotateWebhookSecret: vi.fn(async (id: string) => (id === 'user_1' ? 'whsec_next' : null)),
    },
  }
  const a = new Hono<AppEnv>()
  a.use('*', async (c, next) => {
    c.set('userId', userId)
    await next()
  })
  a.route('/api', apiKeys)
  return { a, env }
}

describe('webhook signing secret routes', () => {
  it("shows the signed-in account's secret and keeps it out of caches", async () => {
    const { a, env } = app()
    const res = await a.request('/api/webhook-secret', {}, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ secret: 'whsec_current' })
    expect(env.DAL.getOrCreateWebhookSecret).toHaveBeenCalledWith('user_1')
  })

  it('rotates only with POST, and returns the new secret', async () => {
    const { a, env } = app()
    expect((await a.request('/api/webhook-secret/rotate', {}, env)).status).toBe(404)
    const res = await a.request('/api/webhook-secret/rotate', { method: 'POST' }, env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ secret: 'whsec_next' })
    expect(env.DAL.rotateWebhookSecret).toHaveBeenCalledWith('user_1')
  })

  it('answers 404 for an account that does not exist', async () => {
    const { a, env } = app('ghost')
    expect((await a.request('/api/webhook-secret', {}, env)).status).toBe(404)
    expect((await a.request('/api/webhook-secret/rotate', { method: 'POST' }, env)).status).toBe(404)
  })
})
