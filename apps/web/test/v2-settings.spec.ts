import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminComment, PublicationConfig } from '../src/lib/types'
import { aboutChanges, aboutOf, domainInput, isApex } from '../src/v2/pages/blogs/settings'
import { commentsIn } from '../src/v2/pages/blogs/comments'
import { forgetOAuthReturn, oauthReturnFor, rememberOAuthReturn } from '../src/lib/oauth-return'
import type { McpAction, McpOutlet } from '@hotmetal/content-core'
import type { McpConnectionInfo } from '../src/lib/api'
import {
  accessDraft,
  accessLine,
  blogChoices,
  blogsLine,
  connectionLine,
  draftProblem,
  narrowRequest,
  planSummary,
  toggleAction,
} from '../src/v2/pages/settings/account'

// Tests run in node: a stand-in for the browser's sessionStorage.
const stored = new Map<string, string>()
vi.stubGlobal('sessionStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, String(v)),
  removeItem: (k: string) => void stored.delete(k),
})

const about = { name: 'Field Notes', tagline: 'Short', description: 'About it', defaultAuthor: 'Sam', writingTone: '' }

describe('aboutChanges', () => {
  it('is null when nothing changed, whitespace included', () => {
    expect(aboutChanges(about, { ...about })).toBeNull()
    expect(aboutChanges(about, { ...about, name: '  Field Notes ' })).toBeNull()
  })

  it('sends trimmed changes', () => {
    expect(aboutChanges(about, { ...about, name: ' New name ', writingTone: 'calm ' })).toEqual({ name: 'New name', writingTone: 'calm' })
  })

  it('never clears the name or the author', () => {
    expect(aboutChanges(about, { ...about, name: '  ', defaultAuthor: '' })).toBeNull()
  })

  it('clears optional fields with null', () => {
    expect(aboutChanges(about, { ...about, tagline: ' ', description: '' })).toEqual({ tagline: null, description: null })
  })

  it('reads missing fields as empty', () => {
    const pub = { name: 'X', tagline: null, description: undefined, defaultAuthor: 'A', writingTone: null } as unknown as PublicationConfig
    expect(aboutOf(pub)).toEqual({ name: 'X', tagline: '', description: '', defaultAuthor: 'A', writingTone: '' })
  })
})

describe('commentsIn', () => {
  const c = (id: string, status: AdminComment['status'], createdAt: number) => ({ id, status, createdAt }) as AdminComment
  const all = [c('a', 'approved', 1), c('b', 'pending', 3), c('d', 'deleted', 9), c('e', 'pending', 2)]

  it('leaves deleted comments out and puts the newest first', () => {
    const r = commentsIn(all, 'all')
    expect(r.shown.map((x) => x.id)).toEqual(['b', 'e', 'a'])
    expect([r.waiting, r.approved, r.all]).toEqual([2, 1, 3])
  })

  it('filters', () => {
    expect(commentsIn(all, 'waiting').shown.map((x) => x.id)).toEqual(['b', 'e'])
    expect(commentsIn(all, 'approved').shown.map((x) => x.id)).toEqual(['a'])
  })

  it('doesn’t reorder the list it was given', () => {
    commentsIn(all, 'all')
    expect(all.map((x) => x.id)).toEqual(['a', 'b', 'd', 'e'])
  })
})

describe('domainInput', () => {
  it('takes a pasted address down to the domain', () => {
    expect(domainInput(' https://Blog.Example.com/posts/1 ')).toBe('blog.example.com')
    expect(domainInput('example.com.')).toBe('example.com')
    expect(domainInput('xn--bcher-kva.example')).toBe('xn--bcher-kva.example')
  })

  it('rejects what the server would', () => {
    for (const bad of ['', 'localhost', '-a.com', 'a-.com', 'a..com', 'exa mple.com', 'example.123', `${'a'.repeat(64)}.com`, `${'a.'.repeat(127)}com`]) {
      expect(domainInput(bad), bad).toBeNull()
    }
  })
})

describe('isApex', () => {
  it('tells a root domain from a subdomain', () => {
    expect(isApex('example.com')).toBe(true)
    expect(isApex('blog.example.com')).toBe(false)
  })
})

describe('oauthReturnFor', () => {
  afterEach(() => forgetOAuthReturn())
  const q = (s: string) => new URLSearchParams(s)

  it('forwards a fresh result to the v2 page that started it', () => {
    rememberOAuthReturn('/v2/settings', 1_000)
    expect(oauthReturnFor(q('connected=linkedin'), 2_000)).toBe('/v2/settings?connected=linkedin')
    expect(oauthReturnFor(q('error=denied'), 2_000)).toBe('/v2/settings?error=denied')
  })

  it('keeps the section to land on', () => {
    rememberOAuthReturn('/v2/settings#sharing', 1_000)
    expect(oauthReturnFor(q('connected=twitter'), 2_000)).toBe('/v2/settings?connected=twitter#sharing')
  })

  it('stays on classic without a result, a remembered page, or freshness', () => {
    expect(oauthReturnFor(q('connected=linkedin'))).toBeNull()
    rememberOAuthReturn('/v2/settings', 0)
    expect(oauthReturnFor(q(''), 1)).toBeNull()
    expect(oauthReturnFor(q('connected=x'), 16 * 60_000)).toBeNull()
  })

  it('only ever forwards to a v2 page', () => {
    for (const path of ['https://evil.example/v2/', '//evil.example', '/dashboard', '/v2/../x', '/v2/x#a#b', '/v2/x?y=1']) {
      rememberOAuthReturn(path, 0)
      expect(oauthReturnFor(q('connected=linkedin'), 1), path).toBeNull()
    }
  })

  it('stops forwarding once forgotten', () => {
    rememberOAuthReturn('/v2/settings', 0)
    forgetOAuthReturn()
    expect(oauthReturnFor(q('connected=linkedin'), 1)).toBeNull()
  })
})

describe('planSummary', () => {
  const end = '2027-01-15T00:00:00.000Z'
  it('offers an upgrade on the free plan, and nothing else', () => {
    const p = planSummary(null)
    expect(p).toMatchObject({ name: 'Creator', tag: null, canUpgrade: true, canManage: false, canCancel: false })
  })

  it('renews, ends, or asks for a card', () => {
    const sub = (status: string) => planSummary({ hasSubscription: true, tier: 'growth', status, currentPeriodEnd: end })
    expect(sub('active')).toMatchObject({ name: 'Growth', canCancel: true, canManage: true, canUpgrade: false })
    expect(sub('active').line).toMatch(/^Renews on /)
    expect(sub('canceled')).toMatchObject({ tag: { text: 'Ending' }, canCancel: false })
    expect(sub('past_due')).toMatchObject({ tag: { tone: 'error' }, canCancel: false, canManage: true })
  })

  it('doesn’t offer to cancel a trial (as classic)', () => {
    expect(planSummary({ hasSubscription: true, tier: 'growth', status: 'trialing', currentPeriodEnd: end }).canCancel).toBe(false)
  })

  it('without the subscription, a paid account isn’t offered an upgrade', () => {
    expect(planSummary(null, 'growth')).toMatchObject({ name: 'Growth', canUpgrade: false, canManage: false })
    expect(planSummary(null, 'creator').canUpgrade).toBe(true)
  })

  it('copes without a date', () => {
    expect(planSummary({ hasSubscription: true, tier: 'growth', status: 'active' }).line).toBe('Renews automatically.')
  })
})

describe('connectionLine', () => {
  const now = 1_000_000_000_000
  const li = (displayName: string | null, tokenExpiresAt: number | null) => ({ provider: 'linkedin', displayName, tokenExpiresAt })
  it('names the account', () => {
    expect(connectionLine(li('Sam', null), now)).toEqual({ text: 'Sam', expired: false, renew: false })
    expect(connectionLine(li(null, null), now).text).toBe('Connected')
  })

  it('warns before a LinkedIn sign-in runs out, and says when it has', () => {
    expect(connectionLine(li('Sam', now / 1000 + 3 * 86400 + 60), now)).toEqual({ text: 'Sam · Connect again within 3 days', expired: false, renew: true })
    expect(connectionLine(li('Sam', now / 1000 + 30 * 86400), now).renew).toBe(false)
    expect(connectionLine(li('Sam', now / 1000 - 1), now)).toMatchObject({ expired: true, renew: true })
  })

  it('ignores X’s short-lived sign-in: the publisher renews it', () => {
    expect(connectionLine({ provider: 'twitter', displayName: 'sam', tokenExpiresAt: now / 1000 - 3600 }, now)).toEqual({ text: 'sam', expired: false, renew: false })
  })
})

describe('assistant access', () => {
  const blogs = [
    { id: 'p1', name: 'One' },
    { id: 'p2', name: 'Two' },
  ]
  const conn = (over: Partial<McpConnectionInfo> = {}): McpConnectionInfo => ({
    id: 'm1',
    label: 'Claude',
    actions: ['read', 'write', 'publish'],
    publicationMode: 'all',
    publicationIds: [],
    outlets: ['linkedin', 'twitter'],
    policyVersion: 4,
    state: 'active',
    createdAt: 0,
    updatedAt: 0,
    revokedAt: null,
    lastUsedAt: null,
    ...over,
  })

  it('starts "all blogs" with every blog ticked', () => {
    expect(accessDraft(conn(), blogs)).toMatchObject({ mode: 'all', ids: ['p1', 'p2'] })
  })

  it('offers only the blogs already granted, marking ones that are gone', () => {
    const c = conn({ publicationMode: 'selected', publicationIds: ['p2', 'gone'] })
    expect(blogChoices(c, blogs)).toEqual([
      { id: 'p2', name: 'Two', available: true },
      { id: 'gone', name: 'A blog that’s gone', available: false },
    ])
    expect(draftProblem(accessDraft(c, blogs), blogs)).toMatch(/gone/)
    expect(draftProblem({ ...accessDraft(c, blogs), ids: [] }, blogs)).toMatch(/at least one/)
    expect(draftProblem({ ...accessDraft(c, blogs), ids: ['p2'] }, blogs)).toBeNull()
  })

  it('keeps Read on', () => {
    const d = accessDraft(conn(), blogs)
    expect(toggleAction(d, 'read')).toBe(d)
    expect(toggleAction(d, 'write').actions).toEqual(['read', 'publish'])
  })

  it('drops sharing with Publish, never widens, and sends the version it saw', () => {
    const c = conn()
    const d = toggleAction(accessDraft(c, blogs), 'publish')
    expect(narrowRequest(c, d)).toEqual({ expectedPolicyVersion: 4, actions: ['read', 'write'], publicationMode: 'all', publicationIds: [], outlets: [] })
    const sneaky = { ...accessDraft(conn({ actions: ['read'], outlets: [] }), blogs), actions: ['read', 'publish'] as McpAction[], outlets: ['linkedin'] as McpOutlet[] }
    expect(narrowRequest(conn({ actions: ['read'], outlets: [] }), sneaky)).toMatchObject({ actions: ['read'], outlets: [] })
    expect(narrowRequest(c, { ...accessDraft(c, blogs), mode: 'selected', ids: ['p1'] })).toMatchObject({ publicationMode: 'selected', publicationIds: ['p1'] })
  })

  it('says what it can do, and where', () => {
    expect(accessLine(conn())).toBe('Can read, write and publish · shares to LinkedIn and X')
    expect(accessLine(conn({ actions: ['read'], outlets: [], state: 'revoked' }))).toBe('Could read')
    expect(blogsLine(conn(), blogs)).toBe('All your blogs, now and later')
    expect(blogsLine(conn({ publicationMode: 'selected', publicationIds: ['p2', 'gone'] }), blogs)).toBe('Two')
    // Without the blog list it counts, rather than say "No blogs".
    expect(blogsLine(conn({ publicationMode: 'selected', publicationIds: ['p2', 'gone'] }), null)).toBe('2 blogs')
  })
})
