import { getAgentByName } from 'agents'
import { anthropic } from '@ai-sdk/anthropic'
import { wrapLanguageModel } from 'ai'
import { Hono } from 'hono'
import type { AppEnv } from '../server'
import type { WriterAgent } from '../agent/writer-agent'
import { createImagePrompt } from '../lib/writing'
import { FalImageError, generateSeedreamImages, SEEDREAM_MODEL, type FalImage } from '../lib/fal-images'
import { logger } from '@hotmetal/shared'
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

  const apiKey = c.env.FAL_KEY?.trim()
  if (!apiKey) {
    logger('web').error('generate-images: FAL_KEY is not set', { component: 'images' })
    return c.json({ error: 'Image generation isn’t available right now.' }, 503)
  }

  const imageGenStart = Date.now()
  let generated: FalImage[]
  try {
    generated = await generateSeedreamImages({ apiKey, prompt: body.prompt.trim(), count: IMAGE_COUNT })
  } catch (err) {
    const rejected = err instanceof FalImageError && err.rejected
    logger('web').error('generate-images error', {
      component: 'images',
      sessionId,
      rejected,
      error: err instanceof Error ? err.message : String(err),
    })
    return rejected
      ? c.json({ error: (err as Error).message }, 422)
      : c.json({ error: 'Couldn’t make images right now. Try again.' }, 502)
  }

  // Count-based usage: there are no tokens to report.
  reportLlmUsage({
    provider: 'fal',
    model: SEEDREAM_MODEL,
    userId: c.get('userId'),
    userTier: c.get('userTier'),
    featureName: 'image_generate',
    durationMs: Date.now() - imageGenStart,
    metadata: {
      trigger: 'user',
      image_count: generated.length,
      ...(session.publicationId ? { publication_id: session.publicationId } : {}),
    },
  })

  // fal's URLs aren't kept for good: copy each image to R2 and hand out ours.
  const imageBaseUrl = c.env.IMAGE_BASE_URL?.trim().replace(/\/$/, '') || ''
  const origin = new URL(c.req.url).origin
  const stored = await Promise.all(
    generated.map(async (img) => {
      try {
        const res = await fetch(img.url, { signal: AbortSignal.timeout(30_000) })
        if (!res.ok || !res.body) throw new Error(`download failed: ${res.status}`)
        const contentType = res.headers.get('content-type')?.split(';')[0] || img.contentType
        const id = crypto.randomUUID()
        const key = `sessions/${sessionId}/${id}.${contentType === 'image/png' ? 'png' : 'jpg'}`
        await c.env.IMAGE_BUCKET.put(key, await res.arrayBuffer(), { httpMetadata: { contentType } })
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
  if (!imageEntries.length) {
    return c.json({ error: 'Couldn’t make images right now. Try again.' }, 502)
  }

  return c.json({ images: imageEntries })
})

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

  // An image must be one this session made or uploaded (generated or inline).
  // Dev URLs: /api/images/sessions/{sessionId}/{id}.jpg
  // Prod URLs: /sessions/{sessionId}/{id}.jpg (on images.hotmetalapp.com)
  if (imageUrl) {
    let urlPath: string
    try {
      urlPath = new URL(imageUrl, 'http://localhost').pathname
    } catch {
      return c.json({ error: 'imageUrl must reference an image from this session' }, 400)
    }
    const devPrefix = `/api/images/sessions/${sessionId}/`
    const prodPrefix = `/sessions/${sessionId}/`
    if (!urlPath.startsWith(devPrefix) && !urlPath.startsWith(prodPrefix)) {
      return c.json({ error: 'imageUrl must reference an image from this session' }, 400)
    }
  }

  const updated = await c.env.DAL.updateSession(sessionId, { featuredImageUrl: imageUrl })
  if (!updated) {
    return c.json({ error: 'Session not found' }, 404)
  }

  // Also update the agent DO state
  const agent = await getAgentByName<Env, WriterAgent>(c.env.WRITER_AGENT, sessionId)
  const doRes = await agent.fetch(new Request('https://internal/update-featured-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ featuredImageUrl: imageUrl }),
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
