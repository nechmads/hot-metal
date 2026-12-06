import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('agents', () => ({ getAgentByName: vi.fn() }))

import { createContentDependencies } from '../src/infrastructure/content-dependencies'

const env = {
  CF_ZONE_ID: 'zone',
  CF_API_TOKEN: 'token',
} as unknown as Parameters<typeof createContentDependencies>[0]

const answer = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe('customDomains.remove', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('deletes the hostname from the zone', async () => {
    const fetch = answer(200, {
      success: true,
      errors: [],
      result: { id: 'cfh_1' },
    })
    vi.stubGlobal('fetch', fetch)
    await createContentDependencies(env).customDomains.remove('cfh_1')
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/zones/zone/custom_hostnames/cfh_1'),
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('treats a hostname that is already gone as removed', async () => {
    vi.stubGlobal(
      'fetch',
      answer(404, {
        success: false,
        errors: [{ code: 1436, message: 'not found' }],
      }),
    )
    await expect(
      createContentDependencies(env).customDomains.remove('cfh_1'),
    ).resolves.toBeUndefined()
  })

  it('reports any other Cloudflare failure', async () => {
    vi.stubGlobal(
      'fetch',
      answer(500, {
        success: false,
        errors: [{ code: 1000, message: 'boom' }],
      }),
    )
    await expect(
      createContentDependencies(env).customDomains.remove('cfh_1'),
    ).rejects.toThrow('boom')
  })
})
