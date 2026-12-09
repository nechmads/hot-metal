import { DEFAULT_IMAGE_SIZE, type ImageSize } from '@hotmetal/content-core'

/**
 * Image generation through fal.ai with two models:
 * - ByteDance Seedream 5.0 Pro for cover images
 *   (https://fal.ai/models/bytedance/seedream/v5/pro/text-to-image), made in
 *   the blog template's exact pixel size;
 * - Google Nano Banana 3 for images inside the article
 *   (https://fal.ai/models/google/nano-banana-3), which draws diagrams, charts
 *   and labels accurately, made at an aspect ratio.
 *
 * Each image is its own synchronous call, and the calls run side by side.
 * Asking one call for several images makes them one after another: on
 * 2026-12-08 a single Seedream call for four 1280² images took 141 seconds.
 * The returned URLs live on fal's CDN, which doesn't promise to keep them, so
 * callers copy the images to R2.
 */

export const SEEDREAM_MODEL = 'bytedance/seedream/v5/pro/text-to-image'
export const NANO_BANANA_MODEL = 'google/nano-banana-3'

/** The shapes an image in the article can take (Nano Banana's `aspect_ratio`). */
export const INLINE_ASPECTS = ['16:9', '4:3', '1:1', '4:5'] as const
export type InlineAspect = (typeof INLINE_ASPECTS)[number]

export function isInlineAspect(value: unknown): value is InlineAspect {
  return typeof value === 'string' && (INLINE_ASPECTS as readonly string[]).includes(value)
}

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
    /** fal's HTTP status, or 0 when fal answered but returned no image. */
    readonly status = 0,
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

/** What one image is made with: Seedream at a pixel size, or Nano Banana at an aspect ratio. */
export type FalImageSpec =
  | {
      model: typeof SEEDREAM_MODEL
      /**
       * Width and height in pixels: the blog template's shape
       * (`templateImageSize` in content-core), since a square cropped to a 16:5
       * strip loses most of the picture. Defaults to a square.
       */
      size?: ImageSize
    }
  | { model: typeof NANO_BANANA_MODEL; aspect: InlineAspect }

interface GenerateOptions {
  apiKey: string
  prompt: string
  count: number
  fetcher?: typeof fetch
  /**
   * How long one call may take. The browser waits as long as it needs to and a
   * Worker's fetch has no time limit of its own, so this only stops a call
   * that has hung. Generous, because giving up doesn't stop fal billing.
   */
  timeoutMs?: number
  /** Stops waiting for fal when the caller gives up (an Autopilot run that ran out of time). */
  signal?: AbortSignal
}

/** The request body for one image. */
function requestBody(spec: FalImageSpec, prompt: string): Record<string, unknown> {
  if (spec.model === NANO_BANANA_MODEL) {
    return {
      prompt,
      aspect_ratio: spec.aspect,
      num_images: 1,
      // 1K is 1344×756 at 16:9: sharp at a blog's column width on a retina
      // screen. WebP was about 15× smaller than PNG for a diagram, with the
      // lettering just as crisp (checked 2026-12-09).
      resolution: '1K',
      output_format: 'webp',
    }
  }
  const size = spec.size ?? DEFAULT_IMAGE_SIZE
  return {
    prompt,
    image_size: { width: size.width, height: size.height },
    num_images: 1,
    output_format: 'jpeg',
    enhance_prompt_mode: 'standard',
    enable_safety_checker: true,
  }
}

/** One image from fal, or a FalImageError (or a fetch/timeout error). */
async function requestFalImage(
  spec: FalImageSpec,
  { apiKey, prompt, fetcher, timeoutMs, signal }: Required<Omit<GenerateOptions, 'count' | 'signal'>> & { signal?: AbortSignal },
): Promise<string> {
  const res = await fetcher(`https://fal.run/${spec.model}`, {
    method: 'POST',
    headers: { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody(spec, prompt)),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
  })

  if (!res.ok) {
    const { types, summary } = readError(await res.text().catch(() => ''))
    // Only a safety refusal is the writer's to fix; any other refusal is ours.
    if (res.status === 422 && types.includes('content_policy_violation')) {
      throw new FalImageError(
        'Couldn’t make images from that description. Try describing it differently.',
        true,
        summary,
        true,
        res.status,
      )
    }
    throw new FalImageError(`Image service error ${res.status}`, false, summary, res.status >= 400 && res.status < 500, res.status)
  }

  const data = (await res.json()) as { images?: { url?: unknown }[]; description?: unknown }
  const url = (data.images ?? []).map((img) => img?.url).find((u): u is string => typeof u === 'string' && !!u)
  if (url) return url
  // Nano Banana answers a prompt it won't draw with text and no image.
  if (spec.model === NANO_BANANA_MODEL) {
    throw new FalImageError(
      'Couldn’t make an image from that description. Try describing it differently.',
      true,
      typeof data.description === 'string' ? data.description.slice(0, 300) : '',
    )
  }
  throw new FalImageError('The image service returned no images.', false)
}

export interface FalImagesResult {
  /** fal's URLs of the images made, in no particular order. */
  images: string[]
  /** Why each of the other calls failed, and how long it ran. */
  failures: { error: unknown; durationMs: number }[]
}

/** Make `count` images, one call each, side by side. Never throws: failures come back in `failures`. */
export async function generateFalImages(
  spec: FalImageSpec,
  { apiKey, prompt, count, fetcher = fetch, timeoutMs = 180_000, signal }: GenerateOptions,
): Promise<FalImagesResult> {
  const images: string[] = []
  const failures: FalImagesResult['failures'] = []
  await Promise.all(
    Array.from({ length: count }, async () => {
      const start = Date.now()
      try {
        images.push(await requestFalImage(spec, { apiKey, prompt, fetcher, timeoutMs, signal }))
      } catch (error) {
        failures.push({ error, durationMs: Date.now() - start })
      }
    }),
  )
  return { images, failures }
}

/** Seedream images in a pixel size (the cover image). */
export function generateSeedreamImages({ size, ...options }: GenerateOptions & { size?: ImageSize }): Promise<FalImagesResult> {
  return generateFalImages({ model: SEEDREAM_MODEL, size }, options)
}

/** A failed call, as scalar fields for the logs. */
export function describeFalFailure(err: unknown) {
  const fal = err instanceof FalImageError ? err : null
  const errorName = err instanceof Error ? err.name : typeof err
  return {
    errorName,
    error: err instanceof Error ? err.message : String(err),
    timedOut: errorName === 'TimeoutError',
    status: fal?.status ?? 0,
    rejected: fal?.rejected ?? false,
    unbilled: fal?.unbilled ?? false,
    detail: fal?.detail ?? '',
  }
}

/** Larger than any image we ask fal for (Seedream up to 2.4 megapixels, Nano Banana 1K PNGs); guards what we copy to R2. */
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

/** The image types we keep from fal, and the file extension each is stored with. */
export const FAL_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type FalImageType = (typeof FAL_IMAGE_TYPES)[number]
export const FAL_IMAGE_EXTENSIONS: Record<FalImageType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** Fetch one generated image from fal's CDN, checking where it comes from, what it is and its size. */
export async function downloadFalImage(
  url: string,
  { fetcher = fetch, timeoutMs = 30_000 }: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ bytes: ArrayBuffer; contentType: FalImageType }> {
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
  if (!FAL_IMAGE_TYPES.includes(type as FalImageType) || declared > MAX_DOWNLOAD) {
    await res.body?.cancel()
    throw new Error(declared > MAX_DOWNLOAD ? `image too large: ${declared} bytes` : `unexpected content type: ${type ?? 'none'}`)
  }
  return { bytes: await readCapped(res, MAX_DOWNLOAD), contentType: type as FalImageType }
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
