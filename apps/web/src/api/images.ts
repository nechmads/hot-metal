import { getAgentByName } from 'agents'
import { anthropic } from '@ai-sdk/anthropic'
import { wrapLanguageModel } from 'ai'
import { Hono } from 'hono'
import type { AppEnv } from '../server'
import type { WriterAgent } from '../agent/writer-agent'
import { createImageAlt, createImagePrompt, createInlineImagePrompt } from '../lib/writing'
import { isInlineAspect, NANO_BANANA_MODEL, SEEDREAM_MODEL } from '../lib/fal-images'
import { makeStoryImages, storyImageUrl } from '../lib/story-images'
import { logger } from '@hotmetal/shared'
import { templateImageSize } from '@hotmetal/content-core'
import { createWilsonMiddleware } from '@hotmetal/shared/server'

const images = new Hono<AppEnv>()

/**
 * Suggest a description for an image, from the latest draft: the cover image,
 * or, with `{ before, after }` (the text around the cursor), an image at that
 * point in the article.
 */
images.post('/sessions/:sessionId/generate-image-prompt', async (c) => {
  const sessionId = c.req.param('sessionId')
  const raw = await c.req.json<{ before?: unknown; after?: unknown }>().catch(() => null)
  const context =
    raw && (typeof raw.before === 'string' || typeof raw.after === 'string')
      ? { before: typeof raw.before === 'string' ? raw.before.slice(-4000) : '', after: typeof raw.after === 'string' ? raw.after.slice(0, 4000) : '' }
      : null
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
  const prompt = context
    ? await createInlineImagePrompt(imgPromptModel, draft, context)
    : await createImagePrompt(imgPromptModel, draft)
  if (!prompt) {
    return c.json({ error: 'Failed to generate prompt' }, 502)
  }

  return c.json({ prompt })
})

/** Options one request makes: four cover images (about $0.07 each), or two for the article. */
const COVER_OPTIONS = 4
const INLINE_OPTIONS = 2

/**
 * Make image options and keep them in R2: cover images with Seedream in the
 * shape the story's blog shows them, or, with `aspect`, images for inside the
 * article with Nano Banana (which come with alt text).
 */
images.post('/sessions/:sessionId/generate-images', async (c) => {
  const sessionId = c.req.param('sessionId')

  const session = await c.env.DAL.getSessionById(sessionId)
  if (!session) return c.json({ error: 'Session not found' }, 404)
  if (session.userId !== c.get('userId')) {
    return c.json({ error: 'Session not found' }, 404)
  }

  const body = await c.req.json<{ prompt?: unknown; aspect?: unknown }>().catch(() => null)
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : ''
  if (!prompt) {
    return c.json({ error: 'prompt is required' }, 400)
  }
  if (prompt.length > 1000) {
    return c.json({ error: 'prompt must be 1000 characters or less' }, 400)
  }
  if (body?.aspect !== undefined && !isInlineAspect(body.aspect)) {
    return c.json({ error: 'aspect must be one of 16:9, 4:3, 1:1 or 4:5' }, 400)
  }
  const aspect = body?.aspect

  // Each image costs real money on fal. The rate limiter stops bursts (it is
  // approximate); makeStoryImages holds the exact daily cap.
  const userId = c.get('userId')
  const { success } = await c.env.IMAGE_RATE_LIMITER.limit({ key: `images:${userId}` })
  if (!success) {
    return c.json({ error: 'That’s a lot of images in a short while. Wait a minute and try again.' }, 429, { 'Retry-After': '60' })
  }

  const common = {
    env: c.env,
    sessionId,
    userId,
    userTier: c.get('userTier'),
    publicationId: session.publicationId ?? null,
    prompt,
    trigger: 'user' as const,
    origin: new URL(c.req.url).origin,
  }

  if (isInlineAspect(aspect)) {
    // The alt text is written while the images are made.
    const altModel = wrapLanguageModel({
      model: anthropic('claude-haiku-4-5-20251001'),
      middleware: createWilsonMiddleware({
        userId, userTier: c.get('userTier'),
        featureName: 'image_alt', trigger: 'user',
        publicationId: session.publicationId ?? undefined,
      }),
    })
    const [result, alt] = await Promise.all([
      makeStoryImages({ ...common, count: INLINE_OPTIONS, spec: { model: NANO_BANANA_MODEL, aspect }, inline: true }),
      createImageAlt(altModel, prompt),
    ])
    if (!result.ok) return c.json({ error: result.error }, result.status)
    return c.json({ images: result.images, alt })
  }

  // Made in the shape the story's blog shows it, so it isn't cropped there.
  const publication = session.publicationId ? await c.env.DAL.getPublicationById(session.publicationId) : null
  const size = templateImageSize(publication?.templateId)
  const result = await makeStoryImages({ ...common, count: COVER_OPTIONS, spec: { model: SEEDREAM_MODEL, size }, inline: false })
  if (!result.ok) return c.json({ error: result.error }, result.status)
  return c.json({ images: result.images })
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

  return c.json({ url: storyImageUrl(c.env, key, new URL(c.req.url).origin) })
})

// Note: Public image serving (GET /api/images/*) is handled in server.ts
// before auth middleware, so it doesn't need to be duplicated here.

export default images
