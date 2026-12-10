import { describe, expect, it, vi } from 'vitest'

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}))

const { ImageQuota } = await import('../src/agent/image-quota')

function quota() {
  const store = new Map<string, unknown>()
  const ctx = { storage: { get: async (k: string) => store.get(k), put: async (k: string, v: unknown) => void store.set(k, v) } }
  return new ImageQuota(ctx as never, {} as never)
}

describe('ImageQuota', () => {
  it('allows up to the limit in a day, then refuses', async () => {
    const q = quota()
    expect(await q.take('2026-12-06', 2)).toEqual({ ok: true, used: 1, granted: 1 })
    expect(await q.take('2026-12-06', 2)).toEqual({ ok: true, used: 2, granted: 1 })
    expect(await q.take('2026-12-06', 2)).toEqual({ ok: false, used: 2, granted: 0 })
  })

  it('starts again on a new day', async () => {
    const q = quota()
    await q.take('2026-12-06', 1)
    expect((await q.take('2026-12-06', 1)).ok).toBe(false)
    expect(await q.take('2026-12-07', 1)).toEqual({ ok: true, used: 1, granted: 1 })
  })

  it('treats -1 as unlimited', async () => {
    const q = quota()
    for (let i = 0; i < 5; i++) expect((await q.take('2026-12-06', -1)).ok).toBe(true)
  })

  it('gives back within the same day only, never below zero', async () => {
    const q = quota()
    await q.take('2026-12-06', 1)
    await q.giveBack('2026-12-05')
    expect((await q.take('2026-12-06', 1)).ok).toBe(false)
    await q.giveBack('2026-12-06')
    await q.giveBack('2026-12-06')
    expect(await q.take('2026-12-06', 1)).toEqual({ ok: true, used: 1, granted: 1 })
  })

  it('takes several at once, only as many as are left', async () => {
    const q = quota()
    expect(await q.take('2026-12-06', 5, 4)).toEqual({ ok: true, used: 4, granted: 4 })
    expect(await q.take('2026-12-06', 5, 4)).toEqual({ ok: true, used: 5, granted: 1 })
    expect(await q.take('2026-12-06', 5, 4)).toEqual({ ok: false, used: 5, granted: 0 })
    await q.giveBack('2026-12-06', 3)
    expect(await q.take('2026-12-06', 5, 4)).toEqual({ ok: true, used: 5, granted: 3 })
    expect(await q.take('2026-12-06', -1, 4)).toMatchObject({ ok: true, granted: 4 })
  })
})
