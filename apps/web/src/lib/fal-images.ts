/**
 * Image generation through fal.ai with ByteDance Seedream 5.0 Pro
 * (https://fal.ai/models/bytedance/seedream/v5/pro/text-to-image).
 *
 * One synchronous call returns every image. The returned URLs live on fal's
 * CDN, which doesn't promise to keep them, so callers copy the images to R2.
 */

export const SEEDREAM_MODEL = 'bytedance/seedream/v5/pro/text-to-image'
const ENDPOINT = `https://fal.run/${SEEDREAM_MODEL}`

/**
 * Square, because the blog templates show a story's image as a square or crop
 * it. 1280² is inside fal's cheaper price tier (up to 1536²) and above the
 * model's minimum of 921,600 pixels.
 */
export const IMAGE_SIZE = { width: 1280, height: 1280 } as const

/** Why fal turned a request down, in words a writer can act on. */
export class FalImageError extends Error {
  constructor(
    message: string,
    /** The writer can fix it by changing the description. */
    readonly rejected: boolean,
    /** What fal said, for the logs. */
    readonly detail = '',
    /**
     * fal turned the request down before making anything (a 4xx answer), so it
     * cost nothing. Timeouts, 5xx answers and network errors may still be billed.
     */
    readonly unbilled = false,
  ) {
    super(message)
    this.name = 'FalImageError'
  }
}

/**
 * fal's validation errors are `{ detail: [{ type, msg, input?, ... }] }`
 * (https://fal.ai/docs/documentation/model-apis/errors). Returns their types,
 * and a summary for the logs that leaves out `input`, which can echo the prompt.
 */
function readError(body: string): { types: string[]; summary: string } {
  try {
    const detail = (JSON.parse(body) as { detail?: unknown }).detail
    if (Array.isArray(detail)) {
      const items = detail.filter((d): d is { type?: unknown; msg?: unknown } => !!d && typeof d === 'object')
      const types = items.flatMap((d) => (typeof d.type === 'string' ? [d.type] : []))
      return {
        types,
        summary: items
          .map((d) => `${String(d.type)}: ${String(d.msg)}`)
          .join('; ')
          .slice(0, 500),
      }
    }
  } catch {
    // Not JSON: keep the start of it.
  }
  return { types: [], summary: body.slice(0, 300) }
}

interface GenerateOptions {
  apiKey: string
  prompt: string
  count: number
  fetcher?: typeof fetch
  /** fal answers in about 10–40 seconds; give up well before the browser does. */
  timeoutMs?: number
}

export async function generateSeedreamImages({
  apiKey,
  prompt,
  count,
  fetcher = fetch,
  timeoutMs = 90_000,
}: GenerateOptions): Promise<string[]> {
  const res = await fetcher(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      image_size: IMAGE_SIZE,
      num_images: count,
      output_format: 'jpeg',
      enhance_prompt_mode: 'standard',
      enable_safety_checker: true,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })

  if (!res.ok) {
    const { types, summary } = readError(await res.text().catch(() => ''))
    // Only a safety refusal is the writer's to fix; any other refusal is ours.
    if (res.status === 422 && types.includes('content_policy_violation')) {
      throw new FalImageError('Couldn’t make images from that description. Try describing it differently.', true, summary, true)
    }
    throw new FalImageError(`Image service error ${res.status}`, false, summary, res.status >= 400 && res.status < 500)
  }

  const data = (await res.json()) as { images?: { url?: unknown }[] }
  const images = (data.images ?? []).flatMap((img) => (typeof img?.url === 'string' && img.url ? [img.url] : []))
  if (!images.length) throw new FalImageError('The image service returned no images.', false)
  return images
}

/** Larger than any 1280² image Seedream returns; guards what we copy to R2. */
const MAX_DOWNLOAD = 15 * 1024 * 1024

/** fal serves results from its own CDN, e.g. `https://v3b.fal.media/files/...`. */
export function isFalMediaUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url)
    return protocol === 'https:' && (hostname === 'fal.media' || hostname.endsWith('.fal.media'))
  } catch {
    return false
  }
}

/** Fetch one generated image from fal's CDN, checking where it comes from, what it is and its size. */
export async function downloadFalImage(
  url: string,
  { fetcher = fetch, timeoutMs = 30_000 }: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ bytes: ArrayBuffer; contentType: 'image/jpeg' | 'image/png' }> {
  if (!isFalMediaUrl(url)) throw new Error('image URL is not on fal’s CDN')
  const signal = AbortSignal.timeout(timeoutMs)
  // Redirects are followed by hand, so each hop is checked before it's requested.
  let res = await fetcher(url, { signal, redirect: 'manual' })
  for (let hops = 0; res.status >= 300 && res.status < 400; hops++) {
    const next = res.headers.get('location')
    await res.body?.cancel()
    const target = next ? new URL(next, url).href : ''
    if (hops >= 3 || !isFalMediaUrl(target)) throw new Error('image URL redirected off fal’s CDN')
    res = await fetcher(target, { signal, redirect: 'manual' })
  }
  if (!res.ok) {
    await res.body?.cancel()
    throw new Error(`download failed: ${res.status}`)
  }
  const type = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  const declared = Number(res.headers.get('content-length'))
  if ((type !== 'image/jpeg' && type !== 'image/png') || declared > MAX_DOWNLOAD) {
    await res.body?.cancel()
    throw new Error(declared > MAX_DOWNLOAD ? `image too large: ${declared} bytes` : `unexpected content type: ${type ?? 'none'}`)
  }
  return { bytes: await readCapped(res, MAX_DOWNLOAD), contentType: type as 'image/jpeg' | 'image/png' }
}

/** The body, stopping as soon as it passes `max` bytes rather than after reading it all. */
async function readCapped(res: Response, max: number): Promise<ArrayBuffer> {
  if (!res.body) return new ArrayBuffer(0)
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      throw new Error(`image too large: over ${max} bytes`)
    }
    chunks.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.byteLength
  }
  return out.buffer
}
