import { describe, expect, it, vi } from 'vitest'
import { downloadFalImage, FalImageError, generateSeedreamImages, IMAGE_SIZE, isFalMediaUrl, SEEDREAM_MODEL } from '../src/lib/fal-images'

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

describe('generateSeedreamImages', () => {
  it('calls Seedream 5.0 Pro on fal with the key, prompt, size and count', async () => {
    const fetcher = vi.fn(async () => ok({ images: [{ url: 'https://v3b.fal.media/a.jpeg', content_type: 'image/jpeg' }] }))
    await generateSeedreamImages({ apiKey: 'k1', prompt: 'a lighthouse', count: 4, fetcher })

    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://fal.run/${SEEDREAM_MODEL}`)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Key k1')
    expect(JSON.parse(init.body as string)).toMatchObject({
      prompt: 'a lighthouse',
      num_images: 4,
      image_size: IMAGE_SIZE,
      output_format: 'jpeg',
    })
  })

  it('returns each image URL, skipping ones without a URL', async () => {
    const fetcher = vi.fn(async () => ok({ images: [{ url: 'https://x/1.jpeg' }, { url: '' }, null, { url: 'https://x/2.png' }] }))
    const images = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 3, fetcher })
    expect(images).toEqual(['https://x/1.jpeg', 'https://x/2.png'])
  })

  it('says the description was refused when fal’s safety check blocks it', async () => {
    const body = JSON.stringify({
      detail: [{ loc: ['body', 'prompt'], msg: 'flagged', type: 'content_policy_violation', input: 'my private prompt' }],
    })
    const fetcher = vi.fn(async () => new Response(body, { status: 422 }))
    const err = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 4, fetcher }).catch((e) => e)
    expect(err).toBeInstanceOf(FalImageError)
    expect(err.rejected).toBe(true)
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
      const err = await generateSeedreamImages({
        apiKey: 'k',
        prompt: 'p',
        count: 4,
        fetcher: vi.fn(async () => new Response(body, { status })),
      }).catch((e) => e)
      expect(err).toBeInstanceOf(FalImageError)
      expect(err.rejected).toBe(false)
      expect(err.unbilled).toBe(status < 500)
      expect(err.message).toContain(String(status))
      expect(err.detail).toBe(status === 422 ? 'value_error: too small' : body)
    }
  })

  it('fails when fal returns no images', async () => {
    const fetcher = vi.fn(async () => ok({ images: [] }))
    await expect(generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 4, fetcher })).rejects.toThrow('no images')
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
