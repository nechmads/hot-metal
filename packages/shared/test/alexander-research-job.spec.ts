import { afterEach, describe, expect, it, vi } from 'vitest'
import { AlexanderApi } from '../src/alexander-api'

const BASE = 'https://alexander.test'
const JOB = 'job_1'

/** Stubs fetch with a handler per call; records each request's method and path. */
function stubFetch(handler: (method: string, path: string, body: unknown) => Response | Promise<Response>) {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET'
    const path = url.replace(BASE, '')
    calls.push(`${method} ${path}`)
    return handler(method, path, init.body ? JSON.parse(init.body as string) : undefined)
  })
  return calls
}

const result = { success: true, jobId: JOB, answer: 'The answer', citations: [{ index: 1, url: 'https://a.test', title: 'A' }] }
const api = () => new AlexanderApi(BASE, 'key')

afterEach(() => vi.unstubAllGlobals())

describe('AlexanderApi research', () => {
  it('sends fast research with level fast', async () => {
    let sent: unknown
    stubFetch((_m, _p, body) => {
      sent = body
      return Response.json(result)
    })
    await api().researchFast({ question: 'q', seed_urls: ['https://a.test'] })
    expect(sent).toEqual({ question: 'q', seed_urls: ['https://a.test'], level: 'fast' })
  })
})

describe('AlexanderApi.waitForResearchJob', () => {
  it('polls until the job completes, then returns its result', async () => {
    let polls = 0
    const calls = stubFetch((_m, path) => {
      if (path.endsWith('/result')) return Response.json(result)
      polls++
      return Response.json({ status: polls < 3 ? 'running' : 'completed' })
    })

    const res = await api().waitForResearchJob(JOB, { timeoutMs: 5_000, pollIntervalMs: 5 })

    expect(res.answer).toBe('The answer')
    expect(polls).toBe(3)
    expect(calls).not.toContain(`POST /research/jobs/${JOB}/cancel`)
  })

  it('keeps polling through a failed status check instead of cancelling', async () => {
    let polls = 0
    const calls = stubFetch((_m, path) => {
      if (path.endsWith('/result')) return Response.json(result)
      polls++
      if (polls === 1) return new Response('upstream error', { status: 502 })
      return Response.json({ status: 'completed' })
    })

    const res = await api().waitForResearchJob(JOB, { timeoutMs: 5_000, pollIntervalMs: 5 })

    expect(res.answer).toBe('The answer')
    expect(calls).not.toContain(`POST /research/jobs/${JOB}/cancel`)
  })

  it('stops at once when a status check fails permanently', async () => {
    let polls = 0
    stubFetch((method) => {
      if (method === 'POST') return Response.json({ success: true })
      polls++
      return Response.json({ error: { code: 'NOT_FOUND' } }, { status: 404 })
    })

    await expect(api().waitForResearchJob(JOB, { timeoutMs: 5_000, pollIntervalMs: 5 })).rejects.toThrow('failed: 404')
    expect(polls).toBe(1)
  })

  it('reports a failed job without cancelling it', async () => {
    const calls = stubFetch(() => Response.json({ status: 'failed', error: { code: 'X', message: 'no sources' } }))

    await expect(api().waitForResearchJob(JOB, { timeoutMs: 5_000, pollIntervalMs: 5 })).rejects.toThrow(
      'Research job failed: no sources',
    )
    expect(calls).not.toContain(`POST /research/jobs/${JOB}/cancel`)
  })

  it('cancels the job when it runs past the timeout', async () => {
    const calls = stubFetch((method) => Response.json(method === 'POST' ? { success: true } : { status: 'running' }))

    await expect(api().waitForResearchJob(JOB, { timeoutMs: 30, pollIntervalMs: 5 })).rejects.toThrow(
      'Research did not finish within 0 seconds',
    )
    expect(calls.at(-1)).toBe(`POST /research/jobs/${JOB}/cancel`)
  })

  it('cancels the job when the caller aborts', async () => {
    const calls = stubFetch((method) => Response.json(method === 'POST' ? { success: true } : { status: 'running' }))
    const controller = new AbortController()
    setTimeout(() => controller.abort(new Error('stopped by user')), 20)

    await expect(
      api().waitForResearchJob(JOB, { timeoutMs: 5_000, pollIntervalMs: 5, signal: controller.signal }),
    ).rejects.toThrow('stopped by user')
    expect(calls.at(-1)).toBe(`POST /research/jobs/${JOB}/cancel`)
  })
})
