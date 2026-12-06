import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import type { AppEnv } from '../src/server'
import type { ContentDependencies, ContentPublication } from '../src/bl/content'
import type { GenerationDependencies, GenerationJob } from '../src/bl/generation'
const state = vi.hoisted(() => ({
  deps: null as ContentDependencies | null,
  gen: null as GenerationDependencies | null,
}))
vi.mock('../src/infrastructure/content-dependencies', () => ({
  createContentDependencies: () => state.deps,
}))
vi.mock('../src/infrastructure/generation-dependencies', () => ({
  createGenerationDependencies: () => state.gen,
}))
vi.mock('@hotmetal/shared/server', () => ({ createWilsonMiddleware: vi.fn() }))
import dashboardIdeas from '../src/api/ideas'
import dashboardMe from '../src/api/me'
import dashboardPublications from '../src/api/publications'
import dashboardSessions from '../src/api/sessions'
import { errorHandler } from '../src/middleware/error-handler'
import { fixture, publication } from './content-fixtures'

let f: ReturnType<typeof fixture>
let app: Hono<AppEnv>
let gen: GenerationDependencies
let job: Partial<GenerationJob> | null
const sessions = new Map<string, Record<string, unknown>>()

function story(overrides: Record<string, unknown> = {}) {
  return {
    id: 'story',
    userId: 'owner',
    title: 'Story',
    status: 'active',
    currentDraftVersion: 1,
    cmsPostId: null,
    publicationId: 'pub',
    readyAt: 1_700_000_000,
    ...overrides,
  }
}

beforeEach(() => {
  f = fixture()
  state.deps = f.deps
  sessions.clear()
  sessions.set('story', story())
  job = null
  gen = {
    mcpEnabled: true,
    users: { getById: vi.fn(async () => ({ id: 'owner', tier: 'creator' })) },
    connections: { getById: vi.fn(async () => null) },
    publications: {
      getById: vi.fn(async (id: string) =>
        ['pub', 'other'].includes(id) ? { id, userId: 'owner' } : id === 'foreign' ? { id, userId: 'someone' } : null,
      ),
    },
    sessions: {
      getById: vi.fn(async (id: string) => sessions.get(id) ?? null),
      update: vi.fn(async (id: string, input: Record<string, unknown>) => {
        const value = sessions.get(id)!
        for (const [key, v] of Object.entries(input)) if (v !== undefined) value[key] = v
        return value
      }),
    },
    jobs: { get: vi.fn(async () => job) },
  } as unknown as GenerationDependencies
  state.gen = gen
  app = new Hono<AppEnv>()
  app.onError(errorHandler)
  app.use('*', async (c, next) => {
    c.set('userId', 'owner')
    c.set('userTier', 'creator')
    c.set('userEmail', 'owner@example.com')
    c.set('userName', 'Owner')
    await next()
  })
  app.route('/api', dashboardPublications)
  app.route('/api', dashboardIdeas)
  app.route('/api', dashboardMe)
  app.route('/api', dashboardSessions)
})

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(
    `https://test/api${path}`,
    {
      method,
      ...(body !== undefined
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    },
    {} as Env,
    { waitUntil: vi.fn(), passThroughOnException: vi.fn(), props: {} },
  )
  return { status: response.status, body: (await response.json()) as Record<string, unknown> }
}

describe('G1: moving a story between blogs', () => {
  it('moves a story to another blog the writer owns, or to no blog', async () => {
    expect((await call('/sessions/story', 'PATCH', { publicationId: 'other' })).body).toMatchObject({
      publicationId: 'other',
    })
    expect((await call('/sessions/story', 'PATCH', { publicationId: null })).body).toMatchObject({
      publicationId: null,
    })
  })
  it('hides blogs the writer does not own', async () => {
    for (const target of ['foreign', 'missing']) {
      expect(await call('/sessions/story', 'PATCH', { publicationId: target })).toEqual({
        status: 404,
        body: { error: 'Publication not found' },
      })
    }
    expect(gen.sessions.update).not.toHaveBeenCalled()
  })
  it('refuses to move a published story', async () => {
    sessions.set('story', story({ status: 'completed', cmsPostId: 'post' }))
    expect((await call('/sessions/story', 'PATCH', { publicationId: 'other' })).status).toBe(409)
    // Sending its current blog back is not a move.
    expect((await call('/sessions/story', 'PATCH', { publicationId: 'pub', title: 'T' })).status).toBe(200)
  })
  it('refuses to move a story an Agents API job is still writing', async () => {
    for (const state of ['queued', 'running'] as const) {
      job = { id: 'story', state }
      expect((await call('/sessions/story', 'PATCH', { publicationId: 'other' })).status).toBe(409)
    }
    job = { id: 'story', state: 'draft_ready' }
    expect((await call('/sessions/story', 'PATCH', { publicationId: 'other' })).status).toBe(200)
  })
  it('rejects a malformed blog id', async () => {
    expect((await call('/sessions/story', 'PATCH', { publicationId: 7 })).status).toBe(400)
  })
  it('does not move another writer’s story', async () => {
    sessions.set('story', story({ userId: 'someone' }))
    expect((await call('/sessions/story', 'PATCH', { publicationId: 'other' })).status).toBe(404)
  })
})

describe('G2: ready for review', () => {
  it('lets the writer clear it but never set it', async () => {
    expect((await call('/sessions/story', 'PATCH', { readyAt: 123 })).status).toBe(400)
    expect((await call('/sessions/story', 'PATCH', { readyAt: null })).body).toMatchObject({ readyAt: null })
    // Already clear: no write, so updated_at (and the weekly count) don't move.
    vi.mocked(gen.sessions.update).mockClear()
    await call('/sessions/story', 'PATCH', { readyAt: null })
    expect(gen.sessions.update).toHaveBeenCalledWith('story', {
      title: undefined,
      status: undefined,
      publicationId: undefined,
    })
  })
})

describe('G3: ideas across blogs', () => {
  it('reads every blog the writer can see in one query', async () => {
    vi.mocked(f.deps.ideas.listByPublications).mockResolvedValueOnce([])
    expect(await call('/ideas?status=new')).toEqual({ status: 200, body: { data: [] } })
    expect(f.deps.ideas.listByPublications).toHaveBeenCalledWith(['pub', 'other'], { status: 'new' })
  })
  it('rejects an unknown status', async () => {
    expect((await call('/ideas?status=nope')).status).toBe(400)
  })
})

describe('G4: template and tagline', () => {
  it('stores the template and tagline when a blog is created', async () => {
    const created = await call('/publications', 'POST', {
      name: 'New',
      slug: 'new-blog',
      templateId: 'editorial',
      tagline: '  Notes from the edge  ',
    })
    expect(created.status).toBe(201)
    expect(f.deps.publications.create).toHaveBeenCalledWith(
      expect.objectContaining({ templateId: 'editorial', tagline: 'Notes from the edge' }),
    )
  })
  it('changes and clears the tagline', async () => {
    await call('/publications/pub', 'PATCH', { tagline: 'Hello' })
    expect(f.deps.publications.update).toHaveBeenLastCalledWith('pub', { tagline: 'Hello' })
    await call('/publications/pub', 'PATCH', { tagline: '' })
    expect(f.deps.publications.update).toHaveBeenLastCalledWith('pub', { tagline: null })
  })
  it('rejects a tagline that is too long or not text', async () => {
    expect((await call('/publications/pub', 'PATCH', { tagline: 'x'.repeat(161) })).status).toBe(400)
    expect((await call('/publications/pub', 'PATCH', { tagline: 5 })).status).toBe(400)
  })
})

describe('G5: blog address availability', () => {
  it('reports free, taken, reserved and invalid addresses', async () => {
    vi.mocked(f.deps.publications.getBySlug).mockImplementation(async (slug) =>
      slug === 'taken' ? ({ ...publication, slug } as ContentPublication) : null,
    )
    expect((await call('/publications/slug-available?slug=fresh')).body).toEqual({
      slug: 'fresh',
      available: true,
    })
    expect((await call('/publications/slug-available?slug=taken')).body).toEqual({
      slug: 'taken',
      available: false,
      reason: 'taken',
    })
    expect((await call('/publications/slug-available?slug=www')).body).toMatchObject({ reason: 'reserved' })
    expect((await call('/publications/slug-available?slug=Not%20OK')).body).toMatchObject({ reason: 'invalid' })
    expect((await call('/publications/slug-available')).status).toBe(400)
  })
  it('refuses to create or rename a blog onto a taken or reserved address', async () => {
    vi.mocked(f.deps.publications.getBySlug).mockImplementation(async (slug) =>
      slug === 'taken' ? ({ ...publication, slug } as ContentPublication) : null,
    )
    expect((await call('/publications', 'POST', { name: 'X', slug: 'taken' })).status).toBe(409)
    expect((await call('/publications', 'POST', { name: 'X', slug: 'cms' })).status).toBe(409)
    expect(f.deps.publications.create).not.toHaveBeenCalled()
    expect((await call('/publications/pub', 'PATCH', { slug: 'taken' })).status).toBe(409)
    // Two requests can both pass the check; the unique index turns the loser into a 409.
    vi.mocked(f.deps.publications.create).mockRejectedValueOnce(
      new Error('D1_ERROR: UNIQUE constraint failed: publications.slug: SQLITE_CONSTRAINT'),
    )
    expect(await call('/publications', 'POST', { name: 'X', slug: 'racing' })).toEqual({
      status: 409,
      body: { error: "The address 'racing' is already taken" },
    })
    vi.mocked(f.deps.publications.update).mockRejectedValueOnce(
      new Error('UNIQUE constraint failed: publications.slug'),
    )
    expect((await call('/publications/pub', 'PATCH', { slug: 'racing' })).status).toBe(409)
    // Keeping its own address is not a conflict.
    expect((await call('/publications/pub', 'PATCH', { slug: publication.slug })).status).toBe(200)
  })
})

describe('G6: account default voice', () => {
  it('returns it on the profile and changes it to a voice the writer can use', async () => {
    expect((await call('/me')).body).toMatchObject({ defaultStyleId: null })
    const updated = await call('/me', 'PATCH', { defaultStyleId: 'prebuilt' })
    expect(f.deps.users.update).toHaveBeenCalledWith('owner', { defaultStyleId: 'prebuilt' })
    expect(updated.status).toBe(200)
    await call('/me', 'PATCH', { defaultStyleId: null })
    expect(f.deps.users.update).toHaveBeenLastCalledWith('owner', { defaultStyleId: null })
  })
  it('rejects unknown voices and other fields', async () => {
    expect((await call('/me', 'PATCH', { defaultStyleId: 'nope' })).status).toBe(400)
    expect((await call('/me', 'PATCH', { tier: 'enterprise' })).status).toBe(400)
    expect(f.deps.users.update).not.toHaveBeenCalled()
  })
})
