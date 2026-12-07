import { DurableObject } from 'cloudflare:workers'

interface DayCount {
  day: string
  count: number
}

/**
 * One per writer (named by user id): counts their uses of a costly feature for
 * the current UTC day. A Durable Object handles one request at a time, so the
 * count is exact even when requests arrive together, unlike a per-location
 * rate limiter.
 */
export class DailyQuota extends DurableObject<Env> {
  /** Takes one of the day's `limit` uses; false when none are left. -1 is unlimited. */
  async take(day: string, limit: number): Promise<{ ok: boolean; used: number }> {
    const saved = await this.ctx.storage.get<DayCount>('count')
    const used = saved?.day === day ? saved.count : 0
    if (limit >= 0 && used >= limit) return { ok: false, used }
    await this.ctx.storage.put<DayCount>('count', { day, count: used + 1 })
    return { ok: true, used: used + 1 }
  }

  /** Gives back a use that cost nothing. */
  async giveBack(day: string): Promise<void> {
    const saved = await this.ctx.storage.get<DayCount>('count')
    if (saved?.day === day && saved.count > 0) await this.ctx.storage.put<DayCount>('count', { day, count: saved.count - 1 })
  }
}

/** A writer's image generation requests today. */
export class ImageQuota extends DailyQuota {}

/** A writer's Talk (live voice) calls today. */
export class TalkQuota extends DailyQuota {}
