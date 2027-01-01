import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server'
import type { ColdEmailCouncil, ColdEmailReview } from '@hotmetal/shared'
import type { AppEnv } from '../src/server'

vi.mock('../src/infrastructure/content-dependencies', () => ({
  createContentDependencies: () => ({}),
}))
vi.mock('../src/infrastructure/generation-dependencies', () => ({
  createGenerationDependencies: () => ({}),
}))
vi.mock('../src/infrastructure/writer-conversation-dependencies', () => ({
  createWriterConversationDependencies: () => ({}),
}))
for (const router of ['me', 'publications', 'ideas', 'styles', 'drafts', 'scout'])
  vi.doMock(`../src/agents-api/v1/${router}`, async () => ({
    default: new (await import('hono')).Hono(),
  }))
const log = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }))
vi.mock('@hotmetal/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@hotmetal/shared')>()),
  logger: () => log,
}))
import { createMcpServer } from '../src/mcp/server'
import { fixture, mcp } from './content-fixtures'

const review: ColdEmailReview = {
  reviewId: 'r1',
  status: 'done',
  url: 'https://coldemails.hotmetalapp.com/s/r1',
  score: 71,
  council: { status: 'failed', result: null },
  reviewers: [],
}
const council = {
  startReview: vi.fn<ColdEmailCouncil['startReview']>(),
  readReview: vi.fn<ColdEmailCouncil['readReview']>(),
}
let connection: ReturnType<typeof fixture>['connection']
const env = () =>
  ({
    MCP_ENABLED: 'true',
    COLD_EMAILS: council,
    DAL: {
      getUserById: async (id: string) => ({ id, tier: 'creator' }),
      getMcpConnectionById: async () => connection,
    },
  }) as unknown as Env

beforeEach(() => {
  vi.clearAllMocks()
  connection = fixture().connection
  council.startReview.mockResolvedValue({ ok: true, reviewId: 'r1', url: review.url })
  council.readReview.mockResolvedValue(review)
})

async function rpc(method: string, params: object, scopes = mcp.scopes) {
  const server = createMcpServer({ ...mcp, scopes }, env(), {} as ExecutionContext)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  try {
    const response = await transport.handleRequest(
      new Request('https://hotmetal.test/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'MCP-Protocol-Version': '2025-11-25',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
    )
    return ((await response.json()) as { result: any }).result
  } finally {
    await server.close()
  }
}
const call = (name: string, args: object) =>
  rpc('tools/call', { name, arguments: args })
const failure = (result: any) => {
  expect(result.isError).toBe(true)
  return JSON.parse(result.content[0].text)
}

describe('the Cold Email Council over MCP', () => {
  it('starts a review for the connected user', async () => {
    const result = await call('reviewColdEmail', {
      body: 'Hi Dana',
      rewrite: true,
      goal: 'A call',
      accountId: 'someone-else',
    })
    expect(result.structuredContent).toEqual({ reviewId: 'r1', status: 'working', url: review.url })
    expect(council.startReview).toHaveBeenCalledWith({
      body: 'Hi Dana',
      rewrite: true,
      goal: 'A call',
      accountId: 'owner',
    })
  })

  it('reads a review as the connected user', async () => {
    const result = await call('getColdEmailReview', { reviewId: 'r1' })
    expect(result.structuredContent).toEqual(review)
    expect(council.readReview).toHaveBeenCalledWith('owner', 'r1')
  })

  it('needs write permission to start, and only read to look', async () => {
    connection.actions = ['read']
    expect(failure(await call('reviewColdEmail', { body: 'Hi' })).code).toBe('FORBIDDEN')
    expect(council.startReview).not.toHaveBeenCalled()
    expect((await call('getColdEmailReview', { reviewId: 'r1' })).isError).not.toBe(true)
    const { tools } = await rpc('tools/list', {}, ['hotmetal:read'])
    const names = tools.map((tool: { name: string }) => tool.name)
    expect(names).toContain('getColdEmailReview')
    expect(names).not.toContain('reviewColdEmail')
  })

  it('says why a review was refused', async () => {
    council.startReview.mockResolvedValue({ ok: false, reason: 'daily_limit', message: 'Try again tomorrow.' })
    expect(failure(await call('reviewColdEmail', { body: 'Hi' }))).toEqual({ error: 'Try again tomorrow.', code: 'RATE_LIMITED' })
    council.readReview.mockResolvedValue(null)
    expect(failure(await call('getColdEmailReview', { reviewId: 'x' })).code).toBe('NOT_FOUND')
  })

  it('logs an unreachable Council without showing the reason', async () => {
    council.startReview.mockRejectedValue(new Error('internal detail'))
    const shown = failure(await call('reviewColdEmail', { body: 'Hi' }))
    expect(shown.code).toBe('SERVICE_UNAVAILABLE')
    expect(shown.error).not.toContain('internal')
    expect(log.error).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ error: 'internal detail' }))
  })
})

describe('the Cold Email Council over the Agents API', () => {
  async function http(method: string, path: string, body?: string) {
    const { default: agentsApi } = await import('../src/agents-api/v1')
    const app = new Hono<AppEnv>()
    app.use('*', async (c, next) => {
      c.set('userId', 'owner')
      await next()
    })
    app.route('/', agentsApi)
    const response = await app.request(path, { method, body }, env())
    return { status: response.status, body: (await response.json()) as any }
  }

  it('starts and reads a review, always as the key’s own account', async () => {
    const started = await http('POST', '/cold-email-reviews', JSON.stringify({ body: 'Hi', accountId: 'someone-else' }))
    expect(started).toEqual({ status: 202, body: { data: { reviewId: 'r1', status: 'working', url: review.url } } })
    expect(council.startReview).toHaveBeenCalledWith({ body: 'Hi', accountId: 'owner' })
    expect(await http('GET', '/cold-email-reviews/r1')).toEqual({ status: 200, body: { data: review } })
  })

  it.each([
    ['invalid', 400, 'VALIDATION_ERROR'],
    ['too_long', 413, 'PAYLOAD_TOO_LARGE'],
    ['daily_limit', 429, 'RATE_LIMITED'],
    ['busy', 503, 'SERVICE_UNAVAILABLE'],
  ] as const)('maps %s to %i', async (reason, status, code) => {
    council.startReview.mockResolvedValue({ ok: false, reason, message: 'Why.' })
    expect(await http('POST', '/cold-email-reviews', '{}')).toEqual({ status, body: { error: 'Why.', code } })
  })

  it('refuses a body that is not an object, and an unknown review', async () => {
    expect((await http('POST', '/cold-email-reviews', '[]')).status).toBe(400)
    expect((await http('POST', '/cold-email-reviews', '{')).body.code).toBe('INVALID_JSON')
    council.readReview.mockResolvedValue(null)
    expect((await http('GET', '/cold-email-reviews/x')).status).toBe(404)
  })
})
