import { DurableObject } from 'cloudflare:workers'

interface DayCount {
  day: string
  count: number
}

/**
 * One per writer (named by user id): counts their image generation requests
 * for the current UTC day. A Durable Object handles one request at a time, so
 * the count is exact even when requests arrive together, unlike the
 * per-location rate limiter in front of it.
 */
export class ImageQuota extends DurableObject<Env> {
  /** Takes one of the day's `limit` requests; false when none are left. */
  async take(day: string, limit: number): Promise<{ ok: boolean; used: number }> {
    const saved = await this.ctx.storage.get<DayCount>('count')
    const used = saved?.day === day ? saved.count : 0
    if (limit >= 0 && used >= limit) return { ok: false, used }
    await this.ctx.storage.put<DayCount>('count', { day, count: used + 1 })
    return { ok: true, used: used + 1 }
  }

  /** Gives back a request that made no images. */
  async giveBack(day: string): Promise<void> {
    const saved = await this.ctx.storage.get<DayCount>('count')
    if (saved?.day === day && saved.count > 0) await this.ctx.storage.put<DayCount>('count', { day, count: saved.count - 1 })
  }
}
