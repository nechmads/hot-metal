import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_IMAGE_SIZE, PUBLICATION_TEMPLATES, templateImageSize } from '@hotmetal/content-core'
import { describeFalFailure, downloadFalImage, FalImageError, generateSeedreamImages, isFalMediaUrl, SEEDREAM_MODEL } from '../src/lib/fal-images'

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('generateSeedreamImages', () => {
  it('calls Seedream 5.0 Pro on fal once per image, side by side, with the key, prompt and size', async () => {
    let inFlight = 0
    let most = 0
    const fetcher = vi.fn(async () => {
      most = Math.max(most, ++inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
      return ok({ images: [{ url: 'https://v3b.fal.media/a.jpeg', content_type: 'image/jpeg' }] })
    })
    const { images, failures } = await generateSeedreamImages({ apiKey: 'k1', prompt: 'a lighthouse', count: 4, fetcher })

    expect(fetcher).toHaveBeenCalledTimes(4)
    expect(most).toBe(4)
    expect(images).toHaveLength(4)
    expect(failures).toEqual([])
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://fal.run/${SEEDREAM_MODEL}`)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Key k1')
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(JSON.parse(init.body as string)).toMatchObject({
      prompt: 'a lighthouse',
      num_images: 1,
      image_size: DEFAULT_IMAGE_SIZE,
      output_format: 'jpeg',
    })
  })

  it('makes images at the size it is given', async () => {
    const fetcher = vi.fn(async () => ok({ images: [{ url: 'https://v3b.fal.media/a.jpeg' }] }))
    await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 1, fetcher, size: { width: 2560, height: 800 } })
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string).image_size).toEqual({ width: 2560, height: 800 })
  })

  it('takes the first image URL of each answer, and counts an answer without one as a failure', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(ok({ images: [{ url: '' }, null, { url: 'https://x/1.jpeg' }] }))
      .mockResolvedValueOnce(ok({ images: [] }))
      .mockResolvedValueOnce(ok({ images: [{ url: 'https://x/2.png' }] }))
    const { images, failures } = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 3, fetcher: fetcher as unknown as typeof fetch })
    expect(images.sort()).toEqual(['https://x/1.jpeg', 'https://x/2.png'])
    expect(failures).toHaveLength(1)
    expect((failures[0].error as Error).message).toContain('no images')
  })

  it('keeps the images that were made when other calls fail or time out', async () => {
    const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(ok({ images: [{ url: 'https://x/1.jpeg' }] }))
      .mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce(new Response('down', { status: 500 }))
    const { images, failures } = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 3, fetcher: fetcher as unknown as typeof fetch })
    expect(images).toEqual(['https://x/1.jpeg'])
    expect(failures).toHaveLength(2)
    for (const f of failures) expect(f.durationMs).toBeGreaterThanOrEqual(0)
    const described = failures.map((f) => describeFalFailure(f.error))
    expect(described).toContainEqual(expect.objectContaining({ errorName: 'TimeoutError', timedOut: true, status: 0, unbilled: false }))
    expect(described).toContainEqual(expect.objectContaining({ errorName: 'FalImageError', timedOut: false, status: 500, detail: 'down' }))
  })

  it('says the description was refused when fal’s safety check blocks it', async () => {
    const body = JSON.stringify({
      detail: [{ loc: ['body', 'prompt'], msg: 'flagged', type: 'content_policy_violation', input: 'my private prompt' }],
    })
    const fetcher = vi.fn(async () => new Response(body, { status: 422 }))
    const { images, failures } = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 4, fetcher })
    expect(images).toEqual([])
    expect(failures).toHaveLength(4)
    const err = failures[0].error as FalImageError
    expect(err).toBeInstanceOf(FalImageError)
    expect(err.rejected).toBe(true)
    expect(err.unbilled).toBe(true)
    expect(err.status).toBe(422)
    expect(err.detail).toBe('content_policy_violation: flagged')
    expect(err.detail).not.toContain('private prompt')
  })

  it('treats any other refusal or failure as ours, keeping fal’s detail', async () => {
    const invalid = JSON.stringify({ detail: [{ loc: ['body', 'image_size'], msg: 'too small', type: 'value_error' }] })
    for (const [status, body] of [
      [422, invalid],
      [400, '{"detail":"bad"}'],
      [500, 'down'],
    ] as const) {
      const { failures } = await generateSeedreamImages({
        apiKey: 'k',
        prompt: 'p',
        count: 1,
        fetcher: vi.fn(async () => new Response(body, { status })),
      })
      const err = failures[0].error as FalImageError
      expect(err).toBeInstanceOf(FalImageError)
      expect(err.rejected).toBe(false)
      expect(err.unbilled).toBe(status < 500)
      expect(err.status).toBe(status)
      expect(err.message).toContain(String(status))
      expect(err.detail).toBe(status === 422 ? 'value_error: too small' : body)
    }
  })

  it('describes a non-Error failure without throwing', () => {
    expect(describeFalFailure('boom')).toMatchObject({ errorName: 'string', error: 'boom', timedOut: false, status: 0 })
  })
})

describe('template image sizes', () => {
  it('stay within Seedream’s limits and fal’s cheaper price tier', () => {
    for (const { id, imageSize } of [...PUBLICATION_TEMPLATES, { id: 'default', imageSize: DEFAULT_IMAGE_SIZE }]) {
      const pixels = imageSize.width * imageSize.height
      expect(pixels, id).toBeGreaterThanOrEqual(921_600)
      expect(pixels, id).toBeLessThanOrEqual(1536 * 1536)
      expect(Number.isInteger(imageSize.width) && Number.isInteger(imageSize.height), id).toBe(true)
      expect(Math.max(imageSize.width / imageSize.height, imageSize.height / imageSize.width), id).toBeLessThanOrEqual(16)
    }
  })

  it('match the shape each template shows, falling back to a square', () => {
    expect(templateImageSize('one-signal')).toEqual({ width: 2560, height: 800 })
    expect(templateImageSize('horizon')).toEqual({ width: 1280, height: 1280 })
    expect(templateImageSize(null)).toEqual(DEFAULT_IMAGE_SIZE)
    expect(templateImageSize('no-such-template')).toEqual(DEFAULT_IMAGE_SIZE)
  })
})

describe('downloadFalImage', () => {
  const img = (type: string | null, bytes = 10, extra: Record<string, string> = {}) =>
    vi.fn(async () => new Response(new Uint8Array(bytes), { headers: { ...(type ? { 'Content-Type': type } : {}), ...extra } }))

  it('only fetches from fal’s CDN over https', async () => {
    expect(isFalMediaUrl('https://v3b.fal.media/files/a.jpeg')).toBe(true)
    expect(isFalMediaUrl('https://fal.media/files/a.jpeg')).toBe(true)
    expect(isFalMediaUrl('http://v3b.fal.media/files/a.jpeg')).toBe(false)
    expect(isFalMediaUrl('https://evilfal.media/a.jpeg')).toBe(false)
    expect(isFalMediaUrl('https://fal.media.evil.com/a.jpeg')).toBe(false)
    expect(isFalMediaUrl('not a url')).toBe(false)
    const fetcher = img('image/jpeg')
    await expect(downloadFalImage('http://169.254.169.254/x', { fetcher })).rejects.toThrow('CDN')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('returns the bytes and type of a JPEG or PNG', async () => {
    const res = await downloadFalImage('https://v3b.fal.media/a.png', { fetcher: img('image/png; charset=binary', 12) })
    expect(res.contentType).toBe('image/png')
    const webp = await downloadFalImage('https://v3b.fal.media/a.webp', { fetcher: img('image/webp', 12) })
    expect(webp.contentType).toBe('image/webp')
    expect(res.bytes.byteLength).toBe(12)
  })

  it('follows redirects only while they stay on fal’s CDN', async () => {
    const hop = (to: string) => new Response(null, { status: 302, headers: { Location: to } })
    const off = vi.fn<typeof fetch>(async () => hop('http://169.254.169.254/x'))
    await expect(downloadFalImage('https://v3b.fal.media/a', { fetcher: off })).rejects.toThrow('redirected')
    expect(off).toHaveBeenCalledOnce()
    expect(off.mock.calls[0][1]).toMatchObject({ redirect: 'manual' })

    const on = vi
      .fn()
      .mockResolvedValueOnce(hop('https://v3.fal.media/b'))
      .mockResolvedValueOnce(new Response(new Uint8Array(3), { headers: { 'Content-Type': 'image/jpeg' } }))
    const res = await downloadFalImage('https://v3b.fal.media/a', { fetcher: on as unknown as typeof fetch })
    expect(res.bytes.byteLength).toBe(3)
    expect(on.mock.calls[1][0]).toBe('https://v3.fal.media/b')
  })

  it('refuses anything that isn’t an image, or is too large', async () => {
    await expect(downloadFalImage('https://v3b.fal.media/a', { fetcher: img('text/html') })).rejects.toThrow('content type')
    await expect(downloadFalImage('https://v3b.fal.media/a', { fetcher: img(null) })).rejects.toThrow('content type')
    await expect(
      downloadFalImage('https://v3b.fal.media/a', { fetcher: img('image/jpeg', 10, { 'Content-Length': String(20 * 1024 * 1024) }) }),
    ).rejects.toThrow('too large')
    await expect(downloadFalImage('https://v3b.fal.media/a', { fetcher: img('image/jpeg', 16 * 1024 * 1024) })).rejects.toThrow('too large')
  })
})

describe('stopping a fal call', () => {
  it('passes the caller’s stop signal to fal, and an abort lands in failures', async () => {
    const stop = new AbortController()
    const fetcher = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(init.signal!.reason))
        }),
    )
    const pending = generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 1, fetcher: fetcher as unknown as typeof fetch, signal: stop.signal })
    stop.abort()
    const { images, failures } = await pending
    expect(images).toEqual([])
    expect(failures).toHaveLength(1)
  })
})
