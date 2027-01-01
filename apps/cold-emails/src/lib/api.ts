import { useEffect, useState, useSyncExternalStore } from 'react'
import registry from '../../council/registry.json'
import type { ApiError, Me, Profile, ProfileInput, ReviewerInfo, Rule, SessionState, SkillInfo, Source, StartRequest } from '../../shared/contract'
import { keep } from './browser'

export const reviewers: readonly ReviewerInfo[] = registry.reviewers
export const presets = registry.presets
export const reviewerOf = (id: string): ReviewerInfo => reviewers.find((reviewer) => reviewer.id === id) ?? { id, name: id, plate: id, lens: '', ink: '#16204a' }

export class RequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
  } catch {
    throw new RequestError("We can't reach the table. Check your connection and try again.", 'offline', 0)
  }
  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const { error, code } = (data ?? {}) as Partial<ApiError>
    throw new RequestError(error ?? 'Something went wrong on our side. Try again in a minute.', code ?? 'internal', response.status)
  }
  return data as T
}

export const api = {
  me: () => request<Me>('GET', '/me'),
  start: (body: StartRequest) => request<{ token: string }>('POST', '/sessions', body),
  session: (token: string) => request<SessionState>('GET', `/sessions/${token}`),
  /** With the edits this browser kept of it. */
  deleteSession: async (token: string) => {
    await request<void>('DELETE', `/sessions/${token}`)
    keep.remove(`edits:${token}`)
  },
  saveProfile: (profile: ProfileInput) => request<Profile>('POST', '/profiles', profile),
  deleteProfile: (id: string) => request<void>('DELETE', `/profiles/${id}`),
  becomeOwner: (key: string) => request<void>('POST', '/owner', { key }),
  skill: (id: string) => request<SkillInfo>('GET', `/skills/${id}`),
}

export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong. Try again.')

// ── What doesn't change while the page is open ──────────────────────────────────

export type Rulebook = ReviewerInfo & { version: string; rules: Rule[]; sources: Source[] }
let rulebooks: Promise<Rulebook[]> | undefined

export function useRulebooks(): Rulebook[] {
  const [books, setBooks] = useState<Rulebook[]>([])
  useEffect(() => {
    rulebooks ??= request<Rulebook[]>('GET', '/reviewers')
    rulebooks.then(setBooks, () => {
      rulebooks = undefined
    })
  }, [])
  return books
}

const nobody: Me = { contactEmail: null, owner: false, sessions: [], profiles: [] }

export function useMe(): { me: Me; loaded: boolean; refresh: () => void } {
  const [me, setMe] = useState<Me | null>(null)
  const refresh = () => void api.me().then(setMe, () => setMe((known) => known ?? nobody))
  useEffect(refresh, [])
  return { me: me ?? nobody, loaded: me !== null, refresh }
}

// ── Following a session ─────────────────────────────────────────────────────────

const POLL_MS = 1_000

export function useSession(token: string): { session: SessionState | null; error: RequestError | null } {
  const [session, setSession] = useState<SessionState | null>(null)
  const [error, setError] = useState<RequestError | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let missed = 0
    async function look() {
      try {
        const next = await api.session(token)
        if (stopped) return
        missed = 0
        setError(null)
        setSession(next)
        if (next.status === 'working') timer = setTimeout(look, POLL_MS)
      } catch (reason) {
        if (stopped) return
        const failure = reason instanceof RequestError ? reason : new RequestError(messageOf(reason), 'internal', 0)
        setError(failure)
        // A dropped connection comes back; a wrong address doesn't.
        if (failure.status !== 404) timer = setTimeout(look, Math.min(15_000, POLL_MS * 2 ** ++missed))
      }
    }
    setSession(null)
    setError(null)
    void look()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [token])
  return { session, error }
}

// ── Where we are ────────────────────────────────────────────────────────────────

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

export const usePath = (): string =>
  useSyncExternalStore(
    subscribe,
    () => window.location.pathname,
    () => '/',
  )

export function navigate(path: string): void {
  history.pushState(null, '', path)
  window.scrollTo(0, 0)
  for (const listener of listeners) listener()
}
