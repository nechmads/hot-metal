import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import type { AppEnv } from '../src/server'

const agentFetch = vi.fn(async () => new Response('{}'))
vi.mock('agents', () => ({ getAgentByName: vi.fn(async () => ({ fetch: agentFetch })) }))
vi.mock('@hotmetal/shared/server', () => ({ createWilsonMiddleware: vi.fn(), reportLlmUsage: vi.fn() }))
vi.mock('@ai-sdk/anthropic', () => ({ anthropic: vi.fn(() => ({})) }))
vi.mock('ai', () => ({ wrapLanguageModel: vi.fn(() => ({})), generateText: vi.fn(async () => ({ text: 'A diagram of the three stages' })) }))

const { default: images, sessionImageKey } = await import('../src/api/images')

const SID = 'sess-1'
const BASE = 'https://images.example.com'
const ORIGIN = 'https://app.example.com'

describe('sessionImageKey', () => {
  it('accepts images this app handed out for the session', () => {
    expect(sessionImageKey(`${BASE}/sessions/${SID}/a.jpg`, SID, BASE, ORIGIN)).toEqual({
      key: `sessions/${SID}/a.jpg`,
      url: `${BASE}/sessions/${SID}/a.jpg`,
    })
    expect(sessionImageKey(`${BASE}/sessions/${SID}/inline/b.png`, SID, `${BASE}/`, ORIGIN)?.key).toBe(`sessions/${SID}/inline/b.png`)
    expect(sessionImageKey(`${ORIGIN}/api/images/sessions/${SID}/a.jpg`, SID, '', ORIGIN)).toEqual({
      key: `sessions/${SID}/a.jpg`,
      url: `${ORIGIN}/api/images/sessions/${SID}/a.jpg`,
    })
  })

  it('rebuilds the URL without credentials, query or fragment', () => {
    expect(sessionImageKey(`https://u:p@images.example.com/sessions/${SID}/a.jpg?x=1#y`, SID, BASE, ORIGIN)?.url).toBe(
      `${BASE}/sessions/${SID}/a.jpg`,
    )
  })

  it('refuses other hosts, schemes, sessions and relative paths', () => {
    for (const url of [
      `https://evil.example/sessions/${SID}/a.jpg`,
      `http://images.example.com/sessions/${SID}/a.jpg`,
      `//evil.example/sessions/${SID}/a.jpg`,
      `/sessions/${SID}/a.jpg`,
      `javascript:alert(1)//sessions/${SID}/a.jpg`,
      `data:image/png;base64,AAAA`,
      `${BASE}/sessions/other/a.jpg`,
      `${BASE}/sessions/${SID}/../other/a.jpg`,
      `${BASE}/sessions/${SID}/%2e%2e/other/a.jpg`,
      `${BASE}/sessions/${SID}/`,
      `${BASE}/sessions/${SID}x/a.jpg`,
    ]) {
      expect(sessionImageKey(url, SID, BASE, ORIGIN), url).toBeNull()
    }
  })
})

describe('POST /sessions/:id/select-image', () => {
  let updateSession: ReturnType<typeof vi.fn>
  let head: ReturnType<typeof vi.fn>

  function call(body: unknown, userId = 'user_1', imageBaseUrl = BASE) {
    updateSession = vi.fn(async (_id: string, data: { featuredImageUrl: string | null }) => ({ featuredImageUrl: data.featuredImageUrl }))
    const env = {
      IMAGE_BASE_URL: imageBaseUrl,
      DAL: { getSessionById: vi.fn(async () => ({ id: SID, userId: 'user_1' })), updateSession },
      IMAGE_BUCKET: { head },
      WRITER_AGENT: {},
    }
    const app = new Hono<AppEnv>()
    app.use('*', async (c, next) => {
      c.set('userId', userId)
      await next()
    })
    app.route('/api', images)
    return app.request(
      `${ORIGIN}/api/sessions/${SID}/select-image`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      env,
    )
  }

  beforeEach(() => {
    agentFetch.mockClear()
    head = vi.fn(async () => ({}))
  })

  it('sets an image the session owns and tells the writing agent', async () => {
    const res = await call({ imageUrl: `${BASE}/sessions/${SID}/a.jpg` })
    expect(res.status).toBe(200)
    expect(head).toHaveBeenCalledWith(`sessions/${SID}/a.jpg`)
    expect(updateSession).toHaveBeenCalledWith(SID, { featuredImageUrl: `${BASE}/sessions/${SID}/a.jpg` })
    expect(agentFetch).toHaveBeenCalledOnce()
    expect(await res.json()).toEqual({ featuredImageUrl: `${BASE}/sessions/${SID}/a.jpg` })
  })

  it('clears the image with null', async () => {
    const res = await call({ imageUrl: null })
    expect(res.status).toBe(200)
    expect(head).not.toHaveBeenCalled()
    expect(updateSession).toHaveBeenCalledWith(SID, { featuredImageUrl: null })
  })

  it('refuses an image from anywhere else', async () => {
    const res = await call({ imageUrl: `https://evil.example/sessions/${SID}/a.jpg` })
    expect(res.status).toBe(400)
    expect(updateSession).not.toHaveBeenCalled()
  })

  it('refuses an image that isn’t in the bucket', async () => {
    head = vi.fn(async () => null)
    const res = await call({ imageUrl: `${BASE}/sessions/${SID}/missing.jpg` })
    expect(res.status).toBe(400)
    expect(updateSession).not.toHaveBeenCalled()
  })

  it('drops a query string or fragment', async () => {
    await call({ imageUrl: `${BASE}/sessions/${SID}/a.jpg?x=1#y` })
    expect(updateSession).toHaveBeenCalledWith(SID, { featuredImageUrl: `${BASE}/sessions/${SID}/a.jpg` })
  })

  it('takes a URL the app serves itself when there is no image domain (local dev)', async () => {
    const res = await call({ imageUrl: `${ORIGIN}/api/images/sessions/${SID}/inline/c.webp` }, 'user_1', '')
    expect(res.status).toBe(200)
    expect(head).toHaveBeenCalledWith(`sessions/${SID}/inline/c.webp`)
  })

  it('rejects bad bodies and other writers', async () => {
    expect((await call({ imageUrl: 5 })).status).toBe(400)
    expect((await call({ imageUrl: '  ' })).status).toBe(400)
    expect((await call({ imageUrl: null }, 'user_2')).status).toBe(404)
  })
})

describe('POST /sessions/:id/generate-images', () => {
  const FAL = 'https://v3b.fal.media/files/one.jpeg'
  let put: ReturnType<typeof vi.fn>
  let take: ReturnType<typeof vi.fn>
  let giveBack: ReturnType<typeof vi.fn>

  function call(env: Record<string, unknown> = {}, body: Record<string, unknown> = { prompt: 'a harbour' }) {
    const app = new Hono<AppEnv>()
    app.use('*', async (c, next) => {
      c.set('userId', 'user_1')
      c.set('userTier', 'creator')
      await next()
    })
    app.route('/api', images)
    return app.request(
      `${ORIGIN}/api/sessions/${SID}/generate-images`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      {
        DAL: {
          getSessionById: vi.fn(async () => ({ id: SID, userId: 'user_1', publicationId: null })),
          getPublicationById: vi.fn(async () => null),
        },
        FAL_API_KEY: 'k',
        IMAGE_BASE_URL: BASE,
        IMAGE_RATE_LIMITER: { limit: vi.fn(async () => ({ success: true })) },
        IMAGE_QUOTA: { idFromName: (n: string) => n, get: () => ({ take, giveBack }) },
        IMAGE_BUCKET: { put },
        ...env,
      },
    )
  }

  beforeEach(() => {
    put = vi.fn(async () => ({}))
    take = vi.fn(async (_day: string, _limit: number, n = 1) => ({ ok: true, used: n, granted: n }))
    giveBack = vi.fn(async () => {})
  })

  it('is unavailable without a fal key', async () => {
    const res = await call({ FAL_API_KEY: '' })
    expect(res.status).toBe(503)
    expect(take).not.toHaveBeenCalled()
  })

  it('slows down a burst before paying fal', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const limit = vi.fn(async () => ({ success: false }))
    const res = await call({ IMAGE_RATE_LIMITER: { limit } })
    expect(res.status).toBe(429)
    expect(limit).toHaveBeenCalledWith({ key: 'images:user_1' })
    expect(take).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('stops at the writer’s daily cap, before paying fal', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    take = vi.fn(async () => ({ ok: false, used: 40, granted: 0 }))
    const res = await call()
    expect(res.status).toBe(429)
    // Counted in images: four options take four of the Creator plan's 40.
    expect(take).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 40, 4)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('copies fal’s images to R2 and returns URLs that select-image accepts', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) =>
        String(input).startsWith('https://fal.run/')
          ? new Response(JSON.stringify({ images: [{ url: FAL }] }), { headers: { 'Content-Type': 'application/json' } })
          : new Response(new Uint8Array(8), { headers: { 'Content-Type': 'image/jpeg' } }),
      )
    const res = await call()
    expect(res.status).toBe(200)
    const { images: out } = (await res.json()) as { images: { id: string; url: string }[] }
    // One fal call per image, each copied to R2.
    expect(fetchSpy.mock.calls.filter(([input]) => String(input).startsWith('https://fal.run/'))).toHaveLength(4)
    expect(out).toHaveLength(4)
    expect(put).toHaveBeenCalledTimes(4)
    const [key] = put.mock.calls[0] as [string]
    expect(key).toMatch(new RegExp(`^sessions/${SID}/[0-9a-f-]+\\.jpg$`))
    expect(out[0].url).toBe(`${BASE}/${key}`)
    expect(sessionImageKey(out[0].url, SID, BASE, ORIGIN)?.key).toBe(key)
    expect(giveBack).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('makes only as many as the day has left', async () => {
    take = vi.fn(async () => ({ ok: true, used: 40, granted: 1 }))
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) =>
        String(input).startsWith('https://fal.run/')
          ? new Response(JSON.stringify({ images: [{ url: FAL }] }), { headers: { 'Content-Type': 'application/json' } })
          : new Response(new Uint8Array(8), { headers: { 'Content-Type': 'image/jpeg' } }),
      )
    const res = await call()
    expect(res.status).toBe(200)
    expect(((await res.json()) as { images: unknown[] }).images).toHaveLength(1)
    expect(fetchSpy.mock.calls.filter(([input]) => String(input).startsWith('https://fal.run/'))).toHaveLength(1)
    fetchSpy.mockRestore()
  })

  it('passes on a safety refusal as the writer’s to fix, and gives the images back', async () => {
    const body = JSON.stringify({
      detail: [{ loc: ['body', 'prompt'], msg: 'flagged', type: 'content_policy_violation', input: 'secret prompt' }],
    })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(body, { status: 422 }))
    const res = await call()
    expect(res.status).toBe(422)
    expect(((await res.json()) as { error: string }).error).toContain('Try describing it differently')
    expect(giveBack).toHaveBeenCalledExactlyOnceWith(expect.any(String), 4)
    fetchSpy.mockRestore()
  })

  it('keeps counting a request fal answered even if no image could be stored', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) =>
        String(input).startsWith('https://fal.run/')
          ? new Response(JSON.stringify({ images: [{ url: FAL }] }), { headers: { 'Content-Type': 'application/json' } })
          : new Response('nope', { status: 404 }),
      )
    const res = await call()
    expect(res.status).toBe(502)
    expect(giveBack).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('gives back only what fal turned down outright, not failures that may be billed', async () => {
    for (const [status, refunded] of [
      [400, true],
      [429, true],
      [500, false],
      [503, false],
    ] as const) {
      giveBack.mockClear()
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{"detail":"x"}', { status }))
      expect((await call()).status).toBe(502)
      expect(giveBack.mock.calls.length, String(status)).toBe(refunded ? 1 : 0)
      fetchSpy.mockRestore()
    }
    giveBack.mockClear()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new DOMException('timed out', 'TimeoutError'))
    expect((await call()).status).toBe(502)
    expect(giveBack).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('returns the images that were made when some fal calls fail, and keeps the request counted', async () => {
    let n = 0
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (!String(input).startsWith('https://fal.run/')) return new Response(new Uint8Array(8), { headers: { 'Content-Type': 'image/jpeg' } })
      n++
      if (n === 1) throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
      if (n === 2) return new Response('down', { status: 500 })
      return new Response(JSON.stringify({ images: [{ url: FAL }] }), { headers: { 'Content-Type': 'application/json' } })
    })
    const res = await call()
    expect(res.status).toBe(200)
    expect(((await res.json()) as { images: unknown[] }).images).toHaveLength(2)
    expect(giveBack).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('gives back each image fal turned down outright, and keeps counting the ones it may bill', async () => {
    let n = 0
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      ++n === 1 ? new Response('down', { status: 500 }) : new Response('{"detail":"x"}', { status: 400 }),
    )
    expect((await call()).status).toBe(502)
    expect(giveBack).toHaveBeenCalledExactlyOnceWith(expect.any(String), 3)
    fetchSpy.mockRestore()
  })

  describe('when fal refuses some calls on safety grounds', () => {
    const refusal = JSON.stringify({ detail: [{ msg: 'flagged', type: 'content_policy_violation' }] })
    function mixed(other: () => Promise<Response>) {
      let n = 0
      return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        if (!String(input).startsWith('https://fal.run/')) return new Response(new Uint8Array(8), { headers: { 'Content-Type': 'image/jpeg' } })
        return ++n === 1 ? new Response(refusal, { status: 422 }) : other()
      })
    }

    it('still returns the images that were made, and gives back the refused one', async () => {
      const fetchSpy = mixed(async () => new Response(JSON.stringify({ images: [{ url: FAL }] }), { headers: { 'Content-Type': 'application/json' } }))
      const res = await call()
      expect(res.status).toBe(200)
      expect(((await res.json()) as { images: unknown[] }).images).toHaveLength(3)
      expect(giveBack).toHaveBeenCalledExactlyOnceWith(expect.any(String), 1)
      fetchSpy.mockRestore()
    })

    it('tells the writer to rephrase when nothing was made, but keeps counting calls that may be billed', async () => {
      const fetchSpy = mixed(async () => {
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
      })
      const res = await call()
      expect(res.status).toBe(422)
      expect(((await res.json()) as { error: string }).error).toContain('Try describing it differently')
      expect(giveBack).toHaveBeenCalledExactlyOnceWith(expect.any(String), 1)
      fetchSpy.mockRestore()
    })
  })

  describe('an image for inside the article', () => {
    const NB = 'https://v3b.fal.media/files/nb.webp'
    function nanoBanana() {
      return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
        String(input).startsWith('https://fal.run/')
          ? new Response(JSON.stringify({ images: [{ url: NB }], description: '' }), { headers: { 'Content-Type': 'application/json' } })
          : new Response(new Uint8Array(8), { headers: { 'Content-Type': 'image/webp' } }),
      )
    }

    it('makes two Nano Banana options at the chosen aspect, kept under inline/, with alt text', async () => {
      const fetchSpy = nanoBanana()
      const res = await call({}, { prompt: 'a three-stage pipeline diagram', aspect: '4:3' })
      expect(res.status).toBe(200)
      const out = (await res.json()) as { images: { url: string }[]; alt: string }
      expect(out.alt).toBe('A diagram of the three stages')
      expect(out.images).toHaveLength(2)
      expect(take).toHaveBeenCalledWith(expect.any(String), 40, 2)
      const falCalls = fetchSpy.mock.calls.filter(([input]) => String(input).startsWith('https://fal.run/'))
      expect(falCalls).toHaveLength(2)
      expect(String(falCalls[0][0])).toBe('https://fal.run/google/nano-banana-3')
      expect(JSON.parse((falCalls[0][1] as RequestInit).body as string)).toMatchObject({ aspect_ratio: '4:3', num_images: 1, output_format: 'webp' })
      const [key] = put.mock.calls[0] as [string]
      expect(key).toMatch(new RegExp(`^sessions/${SID}/inline/[0-9a-f-]+\\.webp$`))
      fetchSpy.mockRestore()
    })

    it('treats an answer with no image as the writer’s to rephrase', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
        async () => new Response(JSON.stringify({ images: [], description: 'I can’t draw that.' }), { headers: { 'Content-Type': 'application/json' } }),
      )
      const res = await call({}, { prompt: 'something', aspect: '1:1' })
      expect(res.status).toBe(422)
      expect(giveBack).not.toHaveBeenCalled()
      fetchSpy.mockRestore()
    })

    it('rejects an aspect it doesn’t offer', async () => {
      const res = await call({}, { prompt: 'x', aspect: '21:9' })
      expect(res.status).toBe(400)
      expect(take).not.toHaveBeenCalled()
    })
  })

  it('makes the images in the shape the story’s blog shows them', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) =>
        String(input).startsWith('https://fal.run/')
          ? new Response(JSON.stringify({ images: [{ url: FAL }] }), { headers: { 'Content-Type': 'application/json' } })
          : new Response(new Uint8Array(8), { headers: { 'Content-Type': 'image/jpeg' } }),
      )
    const getPublicationById = vi.fn(async () => ({ id: 'pub-1', templateId: 'one-signal' }))
    const res = await call({
      DAL: {
        getSessionById: vi.fn(async () => ({ id: SID, userId: 'user_1', publicationId: 'pub-1' })),
        getPublicationById,
      },
    })
    expect(res.status).toBe(200)
    expect(getPublicationById).toHaveBeenCalledWith('pub-1')
    const falCall = fetchSpy.mock.calls.find(([input]) => String(input).startsWith('https://fal.run/'))
    expect(JSON.parse((falCall?.[1] as RequestInit).body as string).image_size).toEqual({ width: 2560, height: 800 })
    fetchSpy.mockRestore()
  })
})

describe('POST /sessions/:id/generate-image-prompt', () => {
  async function call(body?: unknown) {
    const answer = async (req: Request) =>
      new URL(req.url).pathname === '/drafts'
        ? new Response(JSON.stringify({ data: [{ version: 2 }] }))
        : new Response(JSON.stringify({ title: 'Pipelines', content: 'Intro text.' }))
    agentFetch.mockImplementation(answer as unknown as () => Promise<Response>)
    const { generateText } = await import('ai')
    vi.mocked(generateText).mockClear()
    const app = new Hono<AppEnv>()
    app.use('*', async (c, next) => {
      c.set('userId', 'user_1')
      c.set('userTier', 'creator')
      await next()
    })
    app.route('/api', images)
    const res = await app.request(
      `${ORIGIN}/api/sessions/${SID}/generate-image-prompt`,
      body === undefined
        ? { method: 'POST' }
        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      { DAL: { getSessionById: vi.fn(async () => ({ id: SID, userId: 'user_1', publicationId: null })) }, WRITER_AGENT: {} },
    )
    const sent = vi.mocked(generateText).mock.calls[0]?.[0] as unknown as { instructions: string; messages: { content: string }[] }
    return { res, sent }
  }

  it('suggests a cover image when there is no body', async () => {
    const { res, sent } = await call()
    expect(res.status).toBe(200)
    expect(sent.instructions).toContain('featured image')
  })

  it('suggests an image for the spot between the text before and after the cursor', async () => {
    const { res, sent } = await call({ before: `${'x'.repeat(5000)}The pipeline has three stages.`, after: 'Each stage hands off.' })
    expect(res.status).toBe(200)
    expect(sent.instructions).toContain('Nano Banana')
    const text = sent.messages[0].content
    expect(text).toContain('The pipeline has three stages.\n[IMAGE]\nEach stage hands off.')
    // Only the text nearest the cursor is sent.
    expect(text.length).toBeLessThan(4000)
  })
})
