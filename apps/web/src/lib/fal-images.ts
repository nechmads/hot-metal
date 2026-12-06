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

export interface FalImage {
  url: string
  contentType: string
}

/** Why fal turned a request down, in words a writer can act on. */
export class FalImageError extends Error {
  constructor(
    message: string,
    /** The writer can fix it by changing the description. */
    readonly rejected: boolean,
  ) {
    super(message)
    this.name = 'FalImageError'
  }
}

interface GenerateOptions {
  apiKey: string
  prompt: string
  count: number
  fetcher?: typeof fetch
  /** fal answers in about 10–40 seconds; give up well before the browser does. */
  timeoutMs?: number
}

export async function generateSeedreamImages({ apiKey, prompt, count, fetcher = fetch, timeoutMs = 90_000 }: GenerateOptions): Promise<FalImage[]> {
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
    const detail = await res.text().catch(() => '')
    // 422: fal refused the input (most often the safety checker).
    if (res.status === 422 || res.status === 400) {
      throw new FalImageError('Couldn’t make images from that description. Try describing it differently.', true)
    }
    throw new FalImageError(`Image service error ${res.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`, false)
  }

  const data = (await res.json()) as { images?: { url?: unknown; content_type?: unknown }[] }
  const images = (data.images ?? []).flatMap((img) =>
    typeof img.url === 'string' && img.url ? [{ url: img.url, contentType: typeof img.content_type === 'string' ? img.content_type : 'image/jpeg' }] : [],
  )
  if (!images.length) throw new FalImageError('The image service returned no images.', false)
  return images
}
