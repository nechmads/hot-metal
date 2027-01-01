import { Hono, type Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { z } from 'zod'
import { profileSchema, startSchema, type ApiError, type Me, type SkillInfo } from '../shared/contract'
import { councilSkill, reviewers } from './ai/registry'
import type { Skill } from './ai/skill-file'
import { sameSecret } from './crypto'
import { hasTooManyWorkspaces, identifyVisitor, type Visitor } from './db/limits'
import { listSessions, readSession } from './db/sessions'
import { createWorkspace, deleteProfile, findWorkspace, listProfiles, makeOwner, saveProfile, type Workspace } from './db/workspaces'
import type { Env } from './env'
import { deleteSession, Refusal, startSession } from './start'
import { flush, log } from './log'

export { CouncilService } from './service'
export { CouncilWorkflow } from './workflow'

const COOKIE = 'council_desk'
const YEAR_SECONDS = 365 * 24 * 60 * 60
const MAX_BODY_BYTES = 64_000

type App = { Bindings: Env }
const app = new Hono<App>()

const refuse = (c: Context<App>, status: 400 | 403 | 404 | 413 | 429 | 500 | 503, code: string, error: string) => c.json<ApiError>({ error, code }, status)

app.use('/api/*', async (c, next) => {
  // The browser sends the cookie along with other sites' requests in some cases; those say where they come from.
  const origin = c.req.header('Origin')
  if (!['GET', 'HEAD'].includes(c.req.method) && origin !== undefined && origin !== new URL(c.req.url).origin) return refuse(c, 403, 'other_site', 'This request came from another site.')
  await next()
  c.header('Cache-Control', 'no-store')
  c.header('X-Content-Type-Options', 'nosniff')
  c.executionCtx.waitUntil(flush())
})

app.onError((error, c) => {
  if (error instanceof Refusal) return refuse(c, error.status, error.code, error.message)
  if (error instanceof z.ZodError) {
    const issue = error.issues[0]
    return refuse(c, 400, 'invalid', issue?.path[0] === 'contactEmail' ? "That doesn't look like an email address." : `${issue?.path.join('.') || 'The request'}: ${issue?.message ?? 'is not valid'}`)
  }
  log.error('Request failed', { component: 'api', operation: `${c.req.method} ${c.req.routePath}`, error })
  return refuse(c, 500, 'internal', 'Something went wrong on our side. Try again in a minute.')
})

async function readBody<T>(c: Context<App>, schema: z.ZodType<T>): Promise<T> {
  const text = await c.req.text()
  if (text.length > MAX_BODY_BYTES) throw new Refusal(413, 'too_long', 'That is too much text to send at once.')
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Refusal(400, 'invalid', 'The request body must be JSON.')
  }
  return schema.parse(json)
}

const current = (c: Context<App>): Promise<Workspace | null> => {
  const secret = getCookie(c, COOKIE)
  return secret === undefined ? Promise.resolve(null) : findWorkspace(c.env.DB, secret)
}

const visitorOf = (c: Context<App>): Promise<Visitor> => identifyVisitor(c.env.DB, c.req.header('CF-Connecting-IP') ?? 'local')

async function currentOrNew(c: Context<App>, known?: Visitor): Promise<Workspace> {
  const found = await current(c)
  if (found !== null) return found
  const visitor = known ?? (await visitorOf(c))
  if (await hasTooManyWorkspaces(c.env.DB, visitor)) throw new Refusal(429, 'limit_visitor', 'Too many new visitors from this connection today. Please try again tomorrow.')
  const { workspace, secret } = await createWorkspace(c.env.DB, visitor.hash)
  setCookie(c, COOKIE, secret, { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', path: '/', maxAge: YEAR_SECONDS })
  return workspace
}

// ── The reviewers and their rules ───────────────────────────────────────────────

const describe = (id: string, { title, version, markdown, rules, sources }: Skill): SkillInfo => ({ id, title, version, markdown, rules, sources })

app.get('/api/reviewers', (c) => c.json(reviewers.map(({ skill, ...info }) => ({ ...info, version: skill.version, rules: skill.rules, sources: skill.sources }))))

app.get('/api/skills/:id', (c) => {
  const id = c.req.param('id')
  const skill = id === 'council' ? councilSkill : reviewers.find((reviewer) => reviewer.id === id)?.skill
  return skill === undefined ? refuse(c, 404, 'not_found', 'There is no such reviewer.') : c.json(describe(id, skill))
})

// ── Sessions ────────────────────────────────────────────────────────────────────

app.post('/api/sessions', async (c) => {
  const request = await readBody(c, startSchema)
  const visitor = await visitorOf(c)
  const token = await startSession(c.env, await currentOrNew(c, visitor), request, visitor)
  return c.json({ token }, 202)
})

app.get('/api/sessions/:token', async (c) => {
  const session = await readSession(c.env.DB, c.req.param('token'), await current(c))
  return session === null ? refuse(c, 404, 'not_found', "There is nothing at this address. The link may be cut short, or the review was deleted.") : c.json(session)
})

app.delete('/api/sessions/:token', async (c) => {
  const workspace = await current(c)
  const deleted = workspace !== null && (await deleteSession(c.env, workspace, c.req.param('token')))
  return deleted ? c.body(null, 204) : refuse(c, 404, 'not_found', 'This review is not one of yours.')
})

// ── This browser's saved work ───────────────────────────────────────────────────

app.get('/api/me', async (c) => {
  const workspace = await current(c)
  if (workspace === null) return c.json<Me>({ contactEmail: null, owner: false, sessions: [], profiles: [] })
  const [sessions, profiles] = await Promise.all([listSessions(c.env.DB, workspace.id), listProfiles(c.env.DB, workspace.id)])
  return c.json<Me>({ contactEmail: workspace.contactEmail, owner: workspace.owner, sessions, profiles })
})

app.post('/api/profiles', async (c) => {
  const input = await readBody(c, profileSchema)
  const saved = await saveProfile(c.env.DB, (await currentOrNew(c)).id, input)
  return saved === null ? refuse(c, 400, 'too_many', 'You have as many saved profiles as we keep. Delete one first.') : c.json(saved, 201)
})

app.delete('/api/profiles/:id', async (c) => {
  const workspace = await current(c)
  if (workspace !== null) await deleteProfile(c.env.DB, workspace.id, c.req.param('id'))
  return c.body(null, 204)
})

app.post('/api/owner', async (c) => {
  const { key } = await readBody(c, z.object({ key: z.string().min(1).max(200) }))
  if (!c.env.OWNER_KEY || !(await sameSecret(key, c.env.OWNER_KEY))) return refuse(c, 403, 'wrong_key', 'That is not the key.')
  await makeOwner(c.env.DB, (await currentOrNew(c)).id)
  return c.body(null, 204)
})

app.all('/api/*', (c) => refuse(c, 404, 'not_found', 'There is no such endpoint.'))

// ── The page ────────────────────────────────────────────────────────────────────

app.get('*', async (c) => {
  const url = new URL(c.req.url)
  // A review's page is the same file as the landing. Its link is the permission to read it, so it is kept out of
  // search engines and out of the address other sites are told.
  const unlisted = url.pathname !== '/'
  const page = await c.env.ASSETS.fetch(unlisted ? new Request(new URL('/app', url)) : c.req.raw)
  const headers = new Headers(page.headers)
  headers.set('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'")
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', unlisted ? 'no-referrer' : 'strict-origin-when-cross-origin')
  if (unlisted) {
    headers.set('X-Robots-Tag', 'noindex, nofollow')
    headers.set('Cache-Control', 'no-store')
  }
  const known = url.pathname === '/' || url.pathname === '/desk' || url.pathname === '/owner' || /^\/s\/[\w-]{32}$/.test(url.pathname)
  return new Response(page.body, { status: page.ok && !known ? 404 : page.status, headers })
})

export default app
