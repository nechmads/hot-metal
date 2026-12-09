import { getTierLimits, logger } from '@hotmetal/shared'
import { reportLlmUsage } from '@hotmetal/shared/server'
import { describeFalFailure, downloadFalImage, FAL_IMAGE_EXTENSIONS, FalImageError, generateFalImages, NANO_BANANA_MODEL, type FalImageSpec } from './fal-images'

/**
 * Makes a story's images on fal and keeps them in R2: the cover image options
 * the writer picks from, the images the writer puts into the article, and the
 * images the writing partner adds. Every image counts against the writer's
 * daily `imagesPerDay` (the `ImageQuota` Durable Object), whoever asked.
 */

export interface MakeStoryImagesInput {
  env: Env
  sessionId: string
  userId: string
  userTier: string
  publicationId: string | null
  prompt: string
  /** How many images to make; fewer are made when the day has fewer left. */
  count: number
  spec: FalImageSpec
  /** An image for inside the article (kept under `inline/`), not a cover option. */
  inline: boolean
  /** Who asked, for usage reports: the writer, the writing partner in a chat, or Autopilot. */
  trigger: 'user' | 'agent' | 'scout'
  /**
   * The app's origin, for image URLs when there is no `IMAGE_BASE_URL` (local
   * dev, where this app serves `/api/images/*`). Empty gives a path on the app.
   */
  origin: string
  /** Stops waiting for fal when the caller gives up. */
  signal?: AbortSignal
}

export type MakeStoryImagesResult =
  | { ok: true; images: { id: string; url: string }[] }
  | { ok: false; status: 422 | 429 | 502 | 503; error: string }

/** The address an R2 key is served at: the image domain in production, this app otherwise. */
export function storyImageUrl(env: Env, key: string, origin: string): string {
  const base = env.IMAGE_BASE_URL?.trim().replace(/\/$/, '') || ''
  return base ? `${base}/${key}` : `${origin}/api/images/${key}`
}

export async function makeStoryImages(input: MakeStoryImagesInput): Promise<MakeStoryImagesResult> {
  const { env, sessionId, userId, prompt, spec, inline, trigger } = input
  const apiKey = env.FAL_API_KEY?.trim()
  if (!apiKey) {
    logger('web').error('generate-images: FAL_API_KEY is not set', { component: 'images' })
    return { ok: false, status: 503, error: 'Image generation isn’t available right now.' }
  }

  // The writer's ImageQuota object holds the exact daily cap, counted in images.
  if (input.signal?.aborted) return { ok: false, status: 502, error: 'Stopped before the image was made.' }
  const quota = env.IMAGE_QUOTA.get(env.IMAGE_QUOTA.idFromName(userId))
  const day = new Date().toISOString().slice(0, 10)
  const { ok, granted } = await quota.take(day, getTierLimits(input.userTier).imagesPerDay, input.count)
  if (!ok) {
    return {
      ok: false,
      status: 429,
      error: 'You’ve made all the images you can today. You can make more tomorrow, or upload your own.',
    }
  }

  const start = Date.now()
  const { images: generated, failures } = await generateFalImages(spec, { apiKey, prompt, count: granted, signal: input.signal })
  const genMs = Date.now() - start
  for (const { error, durationMs } of failures) {
    logger('web').warn('generate-images: a fal request failed', {
      component: 'images',
      sessionId,
      model: spec.model,
      durationMs,
      ...describeFalFailure(error),
    })
  }
  const errors = failures.map((f) => f.error)
  // Only a request fal turned down outright is given back: once fal may have
  // made an image (even if we timed out or couldn't store it), it counts.
  const unbilled = errors.filter((e) => e instanceof FalImageError && e.unbilled).length
  if (unbilled) await quota.giveBack(day, unbilled).catch(() => {})

  if (!generated.length) {
    const rejection = errors.find((e): e is FalImageError => e instanceof FalImageError && e.rejected)
    // The reason the writer is shown; each call's own reason is logged above.
    const first = describeFalFailure(rejection ?? errors[0])
    logger('web').error('generate-images error', {
      component: 'images',
      sessionId,
      model: spec.model,
      trigger,
      durationMs: genMs,
      failed: errors.length,
      rejected: !!rejection,
      timedOut: first.timedOut,
      status: first.status,
      error: first.error,
      detail: first.detail,
    })
    return rejection
      ? { ok: false, status: 422, error: rejection.message }
      : { ok: false, status: 502, error: 'Couldn’t make images right now. Try again.' }
  }

  // Count-based usage: there are no tokens to report.
  reportLlmUsage({
    provider: 'fal',
    model: spec.model,
    userId,
    userTier: input.userTier,
    featureName: inline ? 'image_generate_inline' : 'image_generate',
    durationMs: genMs,
    metadata: {
      trigger,
      image_count: generated.length,
      // Failed calls that fal may still bill (anything but a 4xx refusal).
      maybe_billed_failures: errors.length - unbilled,
      ...(input.publicationId ? { publication_id: input.publicationId } : {}),
    },
  })

  // fal's URLs aren't kept for good: copy each image to R2 and hand out ours.
  const folder = inline ? `sessions/${sessionId}/inline` : `sessions/${sessionId}`
  const stored = await Promise.all(
    generated.map(async (falUrl) => {
      try {
        const { bytes, contentType } = await downloadFalImage(falUrl)
        const id = crypto.randomUUID()
        const key = `${folder}/${id}.${FAL_IMAGE_EXTENSIONS[contentType]}`
        await env.IMAGE_BUCKET.put(key, bytes, { httpMetadata: { contentType } })
        return { id, url: storyImageUrl(env, key, input.origin) }
      } catch (err) {
        logger('web').error('generate-images: storing an image failed', {
          component: 'images',
          sessionId,
          error: err instanceof Error ? err.message : String(err),
        })
        return null
      }
    }),
  )
  const images = stored.filter((e) => e !== null)
  const summary = {
    component: 'images',
    sessionId,
    model: spec.model,
    trigger,
    durationMs: Date.now() - start,
    generateMs: genMs,
    requested: input.count,
    granted,
    generated: generated.length,
    stored: images.length,
    ...(spec.model === NANO_BANANA_MODEL
      ? { aspect: spec.aspect }
      : spec.size
        ? { width: spec.size.width, height: spec.size.height }
        : {}),
  }
  if (!images.length) {
    logger('web').error('generate-images error: no image could be stored', summary)
    return { ok: false, status: 502, error: 'Couldn’t make images right now. Try again.' }
  }
  logger('web').info('generate-images done', summary)
  return { ok: true, images }
}
