import { DurableObject } from 'cloudflare:workers'

/** One object per Clerk user. Only the signed webhook may invoke it. */
export class VisionSignup extends DurableObject<Env> {
  private delivery?: Promise<void>

  async deliver(id: string, occurredAt: string): Promise<void> {
    const pending = this.delivery ?? this.send(id, occurredAt)
    this.delivery = pending
    try {
      await pending
    } finally {
      if (this.delivery === pending) this.delivery = undefined
    }
  }

  private async send(id: string, occurredAt: string): Promise<void> {
    if (await this.ctx.storage.get<boolean>('delivered')) return
    const { VISION_WEBHOOK_URL, VISION_WEBHOOK_SECRET } = this.env
    if (!VISION_WEBHOOK_URL || !VISION_WEBHOOK_SECRET) throw new Error('Vision not configured')
    const url = new URL(VISION_WEBHOOK_URL)
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('Invalid Vision destination')
    }
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(4_000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${VISION_WEBHOOK_SECRET}`,
        'Idempotency-Key': `hot_metal:sign_up:${id}`,
      },
      body: JSON.stringify({ product: 'hot_metal', event: 'sign_up', id, occurred_at: occurredAt }),
    })
    if (!response.ok) throw new Error('Vision delivery rejected')
    // An ambiguous network failure can still require receiver-side deduplication.
    await this.ctx.storage.put('delivered', true)
  }
}
