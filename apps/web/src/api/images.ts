import { getAgentByName } from 'agents'
import { anthropic } from '@ai-sdk/anthropic'
import { wrapLanguageModel } from 'ai'
import { Hono } from 'hono'
import type { AppEnv } from '../server'
import type { WriterAgent } from '../agent/writer-agent'
import { createImagePrompt } from '../lib/writing'
import { describeFalFailure, downloadFalImage, FalImageError, generateSeedreamImages, SEEDREAM_MODEL } from '../lib/fal-images'
import { getTierLimits, logger } from '@hotmetal/shared'
import { templateImageSize } from '@hotmetal/content-core'
import { createWilsonMiddleware, reportLlmUsage } from '@hotmetal/shared/server'

const images = new Hono<AppEnv>()

/** Generate an image prompt based on the current draft content. */
images.post('/sessions/:sessionId/generate-image-prompt', async (c) => {
  const sessionId = c.req.param('sessionId')
  const session = await c.env.DAL.getSessionById(sessionId)
  if (!session) return c.json({ error: 'Session not found' }, 404)
  if (session.userId !== c.get('userId')) {
    return c.json({ error: 'Session not found' }, 404)
  }

  const agent = await getAgentByName<Env, WriterAgent>(c.env.WRITER_AGENT, sessionId)

  const draftRes = await agent.fetch(new Request('https://internal/drafts', { method: 'GET' }))
  if (!draftRes.ok) {
    return c.json({ error: 'No draft found' }, 400)
  }

  const draftsData = await draftRes.json() as { data: Array<{ version: number }> }
  if (!draftsData.data?.length) {
    return c.json({ error: 'No draft found' }, 400)
  }

  const latestVersion = draftsData.data[draftsData.data.length - 1].version
  const contentRes = await agent.fetch(new Request(`https://internal/drafts/${latestVersion}`, { method: 'GET' }))
  if (!contentRes.ok) {
    return c.json({ error: 'Failed to read draft' }, 500)
  }

  const draft = await contentRes.json() as { title: string | null; content: string }

  const imgPromptModel = wrapLanguageModel({
    model: anthropic('claude-haiku-4-5-20251001'),
    middleware: createWilsonMiddleware({
      userId: c.get('userId'), userTier: c.get('userTier'),
      featureName: 'image_prompt', trigger: 'user',
      publicationId: session.publicationId ?? undefined,
    }),
  })
  const prompt = await createImagePrompt(imgPromptModel, draft)
  if (!prompt) {
    return c.json({ error: 'Failed to generate prompt' }, 502)
  }

  return c.json({ prompt })
})

/** How many options one request makes. Each costs about $0.07 on fal. */
const IMAGE_COUNT = 4

/** Generate image options from a prompt with Seedream 5.0 Pro on fal, kept in R2. */
images.post('/sessions/:sessionId/generate-images', async (c) => {
  const sessionId = c.req.param('sessionId')

  const session = await c.env.DAL.getSessionById(sessionId)
  if (!session) return c.json({ error: 'Session not found' }, 404)
  if (session.userId !== c.get('userId')) {
    return c.json({ error: 'Session not found' }, 404)
  }

  const body = await c.req.json<{ prompt: string }>()
  if (!body.prompt?.trim()) {
    return c.json({ error: 'prompt is required' }, 400)
  }
  if (body.prompt.length > 1000) {
    return c.json({ error: 'prompt must be 1000 characters or less' }, 400)
  }

  const apiKey = c.env.FAL_API_KEY?.trim()
  if (!apiKey) {
    logger('web').error('generate-images: FAL_API_KEY is not set', { component: 'images' })
    return c.json({ error: 'Image generation isn’t available right now.' }, 503)
  }

  // Made in the shape the story's blog shows it, so it isn't cropped there.
  const publication = session.publicationId ? await c.env.DAL.getPublicationById(session.publicationId) : null
  const size = templateImageSize(publication?.templateId)

  // Each request costs real money on fal. The rate limiter stops bursts (it is
  // approximate); the writer's ImageQuota object holds the exact daily cap.
  const userId = c.get('userId')
  const { success } = await c.env.IMAGE_RATE_LIMITER.limit({ key: `images:${userId}` })
  if (!success) {
    return c.json({ error: 'That’s a lot of images in a short while. Wait a minute and try again.' }, 429, { 'Retry-After': '60' })
  }
  const quota = c.env.IMAGE_QUOTA.get(c.env.IMAGE_QUOTA.idFromName(userId))
  const day = new Date().toISOString().slice(0, 10)
  const { ok } = await quota.take(day, getTierLimits(c.get('userTier')).imageGenerationsPerDay)
  if (!ok) {
    return c.json({ error: 'You’ve made all the images you can today. You can make more tomorrow, or upload your own.' }, 429)
  }
  const imageGenStart = Date.now()
  const { images: generated, failures } = await generateSeedreamImages({ apiKey, prompt: body.prompt.trim(), count: IMAGE_COUNT, size })
  const genMs = Date.now() - imageGenStart
  for (const { error, durationMs } of failures) {
    logger('web').warn('generate-images: a fal request failed', {
      component: 'images',
      sessionId,
      durationMs,
      ...describeFalFailure(error),
    })
  }
  const errors = failures.map((f) => f.error)

  if (!generated.length) {
    const rejection = errors.find((e): e is FalImageError => e instanceof FalImageError && e.rejected)
    // Only a request fal turned down outright is given back: once fal may have
    // made an image (even if we timed out or couldn't store it), it counts.
    if (errors.every((e) => e instanceof FalImageError && e.unbilled)) await quota.giveBack(day).catch(() => {})
    // The reason the writer is shown; each call's own reason is logged above.
    const first = describeFalFailure(rejection ?? errors[0])
    logger('web').error('generate-images error', {
      component: 'images',
      sessionId,
      durationMs: genMs,
      failed: errors.length,
      rejected: !!rejection,
      timedOut: first.timedOut,
      status: first.status,
      error: first.error,
      detail: first.detail,
    })
    return rejection
      ? c.json({ error: rejection.message }, 422)
      : c.json({ error: 'Couldn’t make images right now. Try again.' }, 502)
  }

  // Count-based usage: there are no tokens to report.
  reportLlmUsage({
    provider: 'fal',
    model: SEEDREAM_MODEL,
    userId: c.get('userId'),
    userTier: c.get('userTier'),
    featureName: 'image_generate',
    durationMs: genMs,
    metadata: {
      trigger: 'user',
      image_count: generated.length,
      // Failed calls that fal may still bill (anything but a 4xx refusal).
      maybe_billed_failures: errors.filter((e) => !(e instanceof FalImageError && e.unbilled)).length,
      ...(session.publicationId ? { publication_id: session.publicationId } : {}),
    },
  })

  // fal's URLs aren't kept for good: copy each image to R2 and hand out ours.
  const imageBaseUrl = c.env.IMAGE_BASE_URL?.trim().replace(/\/$/, '') || ''
  const origin = new URL(c.req.url).origin
  const stored = await Promise.all(
    generated.map(async (falUrl) => {
      try {
        const { bytes, contentType } = await downloadFalImage(falUrl)
        const id = crypto.randomUUID()
        const key = `sessions/${sessionId}/${id}.${contentType === 'image/png' ? 'png' : 'jpg'}`
        await c.env.IMAGE_BUCKET.put(key, bytes, { httpMetadata: { contentType } })
        // Production: absolute URL via the R2 custom domain. Dev: served by this app.
        return { id, url: imageBaseUrl ? `${imageBaseUrl}/${key}` : `${origin}/api/images/${key}` }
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
  const imageEntries = stored.filter((e) => e !== null)
  const summary = {
    component: 'images',
    sessionId,
    durationMs: Date.now() - imageGenStart,
    generateMs: genMs,
    requested: IMAGE_COUNT,
    width: size.width,
    height: size.height,
    generated: generated.length,
    stored: imageEntries.length,
  }
  if (!imageEntries.length) {
    logger('web').error('generate-images error: no image could be stored', summary)
    return c.json({ error: 'Couldn’t make images right now. Try again.' }, 502)
  }
  logger('web').info('generate-images done', summary)

  return c.json({ images: imageEntries })
})

/**
 * The R2 key of an image URL that this app handed out for the session, or
 * null when the URL points anywhere else (another host, scheme or session).
 */
export function sessionImageKey(
  imageUrl: string,
  sessionId: string,
  imageBaseUrl: string | undefined,
  origin: string,
): { key: string; url: string } | null {
  let url: URL
  try {
    url = new URL(imageUrl)
  } catch {
    return null
  }
  const keyPrefix = `sessions/${sessionId}/`
  const base = imageBaseUrl?.trim().replace(/\/$/, '')
  const roots = [new URL('/api/images', origin)]
  if (base && URL.canParse(base)) roots.unshift(new URL(base))
  for (const root of roots) {
    if (url.origin !== root.origin) continue
    const rootPath = root.pathname.replace(/\/$/, '')
    if (!url.pathname.startsWith(`${rootPath}/${keyPrefix}`)) continue
    const key = url.pathname.slice(rootPath.length + 1)
    // Rebuilt from the root, so credentials, a query or a fragment don't come along.
    return key.length > keyPrefix.length ? { key, url: `${root.origin}${rootPath}/${key}` } : null
  }
  return null
}

/** Set the story's featured image to one of its own images, or clear it with null. */
images.post('/sessions/:sessionId/select-image', async (c) => {
  const sessionId = c.req.param('sessionId')
  const session = await c.env.DAL.getSessionById(sessionId)
  if (!session) return c.json({ error: 'Session not found' }, 404)
  if (session.userId !== c.get('userId')) {
    return c.json({ error: 'Session not found' }, 404)
  }

  const body = await c.req.json<{ imageUrl: string | null }>().catch(() => null)
  if (!body || (body.imageUrl !== null && typeof body.imageUrl !== 'string')) {
    return c.json({ error: 'imageUrl must be a string or null' }, 400)
  }
  const imageUrl = body.imageUrl?.trim() || null
  if (body.imageUrl !== null && !imageUrl) {
    return c.json({ error: 'imageUrl is required' }, 400)
  }

  // An image must be one this session made or uploaded, at an address this
  // app handed out: IMAGE_BASE_URL/sessions/{id}/… in production, or
  // {origin}/api/images/sessions/{id}/… when there's no image domain (dev).
  let featuredImageUrl: string | null = null
  if (imageUrl) {
    const image = sessionImageKey(imageUrl, sessionId, c.env.IMAGE_BASE_URL, new URL(c.req.url).origin)
    if (!image || !(await c.env.IMAGE_BUCKET.head(image.key))) {
      return c.json({ error: 'imageUrl must reference an image from this session' }, 400)
    }
    featuredImageUrl = image.url
  }

  const updated = await c.env.DAL.updateSession(sessionId, { featuredImageUrl })
  if (!updated) {
    return c.json({ error: 'Session not found' }, 404)
  }

  // Also update the agent DO state
  const agent = await getAgentByName<Env, WriterAgent>(c.env.WRITER_AGENT, sessionId)
  const doRes = await agent.fetch(new Request('https://internal/update-featured-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ featuredImageUrl }),
  }))

  if (!doRes.ok) {
    logger('web').error('Failed to update DO state for session', { component: 'images', sessionId, body: await doRes.text().catch(() => '') })
  }

  return c.json({ featuredImageUrl: updated.featuredImageUrl })
})

/** Upload an image file for inline use in a draft. */
images.post('/sessions/:sessionId/upload-inline-image', async (c) => {
  const sessionId = c.req.param('sessionId')
  const session = await c.env.DAL.getSessionById(sessionId)
  if (!session) return c.json({ error: 'Session not found' }, 404)
  if (session.userId !== c.get('userId')) {
    return c.json({ error: 'Session not found' }, 404)
  }

  let formData: FormData
  try {
    formData = await c.req.formData()
  } catch {
    return c.json({ error: 'Invalid multipart request' }, 400)
  }

  const file = formData.get('file')
  if (!(file instanceof File)) {
    return c.json({ error: 'No file provided' }, 400)
  }

  const MAX_SIZE = 5 * 1024 * 1024
  if (file.size > MAX_SIZE) {
    return c.json({ error: 'File exceeds 5MB limit' }, 400)
  }

  const ALLOWED_TYPES: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
  }
  const ext = ALLOWED_TYPES[file.type]
  if (!ext) {
    return c.json({ error: 'Unsupported image type. Use JPEG, PNG, WebP, or GIF.' }, 400)
  }

  const key = `sessions/${sessionId}/inline/${crypto.randomUUID()}.${ext}`
  try {
    const buffer = await file.arrayBuffer()
    await c.env.IMAGE_BUCKET.put(key, buffer, {
      httpMetadata: { contentType: file.type },
    })
  } catch (err) {
    logger('web').error('R2 inline image upload error', { component: 'images', error: err instanceof Error ? err.message : String(err) })
    return c.json({ error: 'Upload failed, please try again' }, 502)
  }

  const imageBaseUrl = c.env.IMAGE_BASE_URL?.trim().replace(/\/$/, '') || ''
  const origin = new URL(c.req.url).origin
  const url = imageBaseUrl
    ? `${imageBaseUrl}/${key}`
    : `${origin}/api/images/${key}`

  return c.json({ url })
})

// Note: Public image serving (GET /api/images/*) is handled in server.ts
// before auth middleware, so it doesn't need to be duplicated here.

export default images
