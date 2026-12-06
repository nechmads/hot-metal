import { describe, expect, it, vi } from 'vitest'
import { FalImageError, generateSeedreamImages, IMAGE_SIZE, SEEDREAM_MODEL } from '../src/lib/fal-images'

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

  it('returns each image URL with its type, skipping ones without a URL', async () => {
    const fetcher = vi.fn(async () =>
      ok({ images: [{ url: 'https://x/1.jpeg', content_type: 'image/jpeg' }, { url: '' }, { url: 'https://x/2.png' }] }),
    )
    const images = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 3, fetcher })
    expect(images).toEqual([
      { url: 'https://x/1.jpeg', contentType: 'image/jpeg' },
      { url: 'https://x/2.png', contentType: 'image/jpeg' },
    ])
  })

  it('says the description was refused when fal rejects the input', async () => {
    const fetcher = vi.fn(async () => new Response('{"detail":"content policy"}', { status: 422 }))
    const err = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 4, fetcher }).catch((e) => e)
    expect(err).toBeInstanceOf(FalImageError)
    expect(err.rejected).toBe(true)
  })

  it('reports other failures as not the writer’s to fix', async () => {
    const fetcher = vi.fn(async () => new Response('down', { status: 500 }))
    const err = await generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 4, fetcher }).catch((e) => e)
    expect(err).toBeInstanceOf(FalImageError)
    expect(err.rejected).toBe(false)
    expect(err.message).toContain('500')
  })

  it('fails when fal returns no images', async () => {
    const fetcher = vi.fn(async () => ok({ images: [] }))
    await expect(generateSeedreamImages({ apiKey: 'k', prompt: 'p', count: 4, fetcher })).rejects.toThrow('no images')
  })
})
