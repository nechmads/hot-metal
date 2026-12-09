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
  /**
   * Takes up to `n` of the day's `limit` uses (-1 is unlimited). `granted` is
   * how many it took: fewer than asked when the day has fewer left, and 0 (with
   * `ok` false) when none are left.
   */
  async take(day: string, limit: number, n = 1): Promise<{ ok: boolean; used: number; granted: number }> {
    const saved = await this.ctx.storage.get<DayCount>('count')
    const used = saved?.day === day ? saved.count : 0
    const granted = limit < 0 ? n : Math.max(0, Math.min(n, limit - used))
    if (granted === 0) return { ok: false, used, granted }
    await this.ctx.storage.put<DayCount>('count', { day, count: used + granted })
    return { ok: true, used: used + granted, granted }
  }

  /** Gives back `n` uses that cost nothing. */
  async giveBack(day: string, n = 1): Promise<void> {
    const saved = await this.ctx.storage.get<DayCount>('count')
    if (saved?.day === day && saved.count > 0 && n > 0)
      await this.ctx.storage.put<DayCount>('count', { day, count: Math.max(0, saved.count - n) })
  }
}

/** The images a writer had made today (each option, and each image the writing partner makes, is one). */
export class ImageQuota extends DailyQuota {}

/** A writer's Talk (live voice) calls today. */
export class TalkQuota extends DailyQuota {}
