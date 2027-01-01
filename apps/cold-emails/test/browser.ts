import { introspectWorkflow } from 'cloudflare:test'
import { env as testEnv, exports } from 'cloudflare:workers'
import { beforeEach, expect } from 'vitest'
import type { SessionState, StartRequest } from '../shared/contract'
import type { Env } from '../worker/env'

export const env = testEnv as unknown as Env & { NOTIFICATIONS: { sent(): Promise<{ email: string; url: string; score: number }[]> } }
const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default
export const SITE = 'https://coldemails.hotmetalapp.com'

let ip = 0
/** A browser: keeps its cookie, and has an address of its own. */
export function browser() {
  let cookie = ''
  const address = `10.0.0.${++ip}`
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const response = await worker.fetch(
      new Request(SITE + path, { method, headers: { Cookie: cookie, 'CF-Connecting-IP': address, ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }),
    )
    cookie = response.headers.get('Set-Cookie')?.split(';')[0] ?? cookie
    return response
  }
}

export const EMAIL = { subject: 'Returns', body: 'Hello there,\nWe do returns.' }
export const request = (over: Partial<StartRequest> = {}): StartRequest => ({ mode: 'review', reviewers: ['braun', 'ogilvy'], brief: { email: EMAIL }, contactEmail: 'rae@example.com', ...over })

/** Starts a session and waits for its workflow to end. */
export async function run(visit: ReturnType<typeof browser>, body: StartRequest): Promise<SessionState> {
  await using workflows = await introspectWorkflow(env.COUNCIL)
  await workflows.modifyAll(async (workflow) => {
    await workflow.disableSleeps()
    await workflow.disableRetryDelays()
  })
  const started = await visit('POST', '/api/sessions', body)
  expect(started.status).toBe(202)
  const { token } = await started.json<{ token: string }>()
  for (const instance of await workflows.get()) await instance.waitForStatus('complete')
  return (await visit('GET', `/api/sessions/${token}`)).json<SessionState>()
}

beforeEach(async () => {
  await env.DB.batch(['sessions', 'profiles', 'workspaces', 'runs', 'leads'].map((table) => env.DB.prepare(`DELETE FROM ${table}`)))
})
