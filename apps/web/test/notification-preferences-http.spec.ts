import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import type { AppEnv } from '../src/server'
import notifications from '../src/api/notifications'

function app() {
  const prefs = { newIdeas: true, draftReady: true, postPublished: true, newComment: true }
  const updateNotificationPreferences = vi.fn(async (_userId: string, data: Record<string, boolean | undefined>) => {
    for (const [k, v] of Object.entries(data)) if (v !== undefined) Object.assign(prefs, { [k]: v })
    return { ...prefs }
  })
  const env = {
    DAL: { getOrCreateNotificationPreferences: vi.fn(async () => ({ ...prefs })), updateNotificationPreferences },
  }
  const a = new Hono<AppEnv>()
  a.use('*', async (c, next) => {
    c.set('userId', 'user_1')
    await next()
  })
  a.route('/api', notifications)
  const patch = (body: unknown) =>
    a.request('/api/notifications/preferences', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, env)
  return { patch, updateNotificationPreferences }
}

describe('PATCH /notifications/preferences', () => {
  it('saves the new-comment email preference on its own', async () => {
    const { patch, updateNotificationPreferences } = app()
    const res = await patch({ newComment: false })
    expect(res.status).toBe(200)
    expect(updateNotificationPreferences).toHaveBeenCalledWith('user_1', expect.objectContaining({ newComment: false }))
    expect(await res.json()).toMatchObject({ newComment: false })
  })

  it('returns every preference, so the page keeps the ones it didn’t change', async () => {
    const { patch } = app()
    const res = await patch({ newIdeas: false })
    expect(Object.keys(await res.json()).sort()).toEqual(['draftReady', 'newComment', 'newIdeas', 'postPublished'])
  })

  it('rejects a value that isn’t a boolean', async () => {
    const { patch } = app()
    expect((await patch({ newComment: 'no' })).status).toBe(400)
    expect((await patch({})).status).toBe(400)
    expect((await patch(null)).status).toBe(400)
    expect((await patch([true])).status).toBe(400)
  })
})
