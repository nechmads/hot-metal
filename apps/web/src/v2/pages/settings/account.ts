import type { McpAction, McpOutlet, McpPublicationMode } from '@hotmetal/content-core'
import { getTierDisplayName } from '@hotmetal/shared'
import type { McpConnectionInfo, SubscriptionInfo } from '@/lib/api'

function longDate(iso: string | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
}

export interface PlanSummary {
  name: string
  /** A word next to the name when the plan isn't simply running. */
  tag: { text: string; tone: 'warn' | 'error' | 'plain' } | null
  line: string
  /** Paddle's billing page (card, invoices). */
  canManage: boolean
  canCancel: boolean
  canUpgrade: boolean
}

/**
 * What the plan card says, from the subscription. `accountTier` (the user's
 * own tier) stands in when the subscription couldn't be read, so a paid
 * account isn't offered an upgrade it already has.
 */
export function planSummary(sub: SubscriptionInfo | null, accountTier?: string | null): PlanSummary {
  if (!sub && accountTier && accountTier !== 'creator') {
    return {
      name: getTierDisplayName(accountTier),
      tag: null,
      line: 'Couldn’t load your billing details. Reload the page to manage billing.',
      canManage: false,
      canCancel: false,
      canUpgrade: false,
    }
  }
  const name = getTierDisplayName(sub?.tier ?? 'creator')
  if (!sub?.hasSubscription) {
    return { name, tag: null, line: 'Free. Upgrade any time for more blogs and more Autopilot.', canManage: false, canCancel: false, canUpgrade: true }
  }
  const end = longDate(sub.currentPeriodEnd)
  const paid = { name, canManage: true, canUpgrade: false }
  switch (sub.status) {
    case 'active':
      return { ...paid, tag: null, line: end ? `Renews on ${end}.` : 'Renews automatically.', canCancel: true }
    case 'canceled':
      return { ...paid, tag: { text: 'Ending', tone: 'warn' }, line: `${end ? `Ends on ${end}` : 'Ends at the end of this period'}. After that you’re on Creator.`, canCancel: false }
    case 'past_due':
      return { ...paid, tag: { text: 'Payment failed', tone: 'error' }, line: 'The last payment didn’t go through. Update your card in billing.', canCancel: false }
    case 'trialing':
      return { ...paid, tag: { text: 'Trial', tone: 'plain' }, line: end ? `Your trial ends on ${end}.` : 'You’re on a trial.', canCancel: false }
    case 'paused':
      return { ...paid, tag: { text: 'Paused', tone: 'plain' }, line: 'Paused. Resume it in billing.', canCancel: false }
    default:
      return { ...paid, tag: null, line: end ? `Renews on ${end}.` : '', canCancel: false }
  }
}

/**
 * The line under a connected LinkedIn or X account: who it is, and, for
 * LinkedIn, a warning when its sign-in runs out soon (or did). `renew` asks
 * for Connect again. X's sign-in lasts about two hours but the publisher
 * renews it on its own, so its expiry means nothing to the writer.
 */
export function connectionLine(
  conn: { provider: string; displayName: string | null; tokenExpiresAt: number | null },
  now = Date.now(),
): { text: string; expired: boolean; renew: boolean } {
  const who = conn.displayName?.trim() || 'Connected'
  if (conn.provider !== 'linkedin' || !conn.tokenExpiresAt) return { text: who, expired: false, renew: false }
  const left = conn.tokenExpiresAt * 1000 - now
  if (left <= 0) return { text: `${who} · Signed out. Connect again to keep sharing.`, expired: true, renew: true }
  const days = Math.floor(left / 86_400_000)
  if (days < 7) return { text: `${who} · Connect again within ${days <= 1 ? 'a day' : `${days} days`}`, expired: false, renew: true }
  return { text: who, expired: false, renew: false }
}

/** A draft of what an assistant may do, as the Reduce access dialog edits it. */
export interface AccessDraft {
  actions: McpAction[]
  outlets: McpOutlet[]
  mode: McpPublicationMode
  /** The blogs ticked while `mode` is 'selected'. */
  ids: string[]
}

export interface BlogChoice {
  id: string
  name: string
  /** False for a blog that was deleted since it was granted. */
  available: boolean
}

type Named = { id: string; name: string }

/** The draft starts where the connection is. "All blogs" starts with every blog ticked, in case they narrow it. */
export function accessDraft(conn: McpConnectionInfo, blogs: readonly Named[]): AccessDraft {
  return {
    actions: [...conn.actions],
    outlets: [...conn.outlets],
    mode: conn.publicationMode,
    ids: conn.publicationMode === 'all' ? blogs.map((b) => b.id) : [...conn.publicationIds],
  }
}

/** The blogs to tick from. Access can only shrink, so a connection to some blogs offers only those. */
export function blogChoices(conn: McpConnectionInfo, blogs: readonly Named[]): BlogChoice[] {
  if (conn.publicationMode === 'all') return blogs.map((b) => ({ id: b.id, name: b.name, available: true }))
  const names = new Map(blogs.map((b) => [b.id, b.name]))
  return conn.publicationIds.map((id) => ({ id, name: names.get(id) ?? 'A blog that’s gone', available: names.has(id) }))
}

/** Why the draft can't be saved yet; null when it can. */
export function draftProblem(draft: AccessDraft, blogs: readonly Named[]): string | null {
  if (draft.mode === 'all') return null
  if (draft.ids.length === 0) return 'Choose at least one blog.'
  const live = new Set(blogs.map((b) => b.id))
  if (draft.ids.some((id) => !live.has(id))) return 'Untick the blog that’s gone to save.'
  return null
}

/** Read is always on; the rest toggle. */
export function toggleAction(draft: AccessDraft, action: McpAction): AccessDraft {
  if (action === 'read') return draft
  const on = draft.actions.includes(action)
  return { ...draft, actions: on ? draft.actions.filter((a) => a !== action) : [...draft.actions, action] }
}

/** What to send. Sharing needs Publish, so it goes when Publish does, and only within what was granted. */
export function narrowRequest(conn: McpConnectionInfo, draft: AccessDraft) {
  const actions = conn.actions.filter((a) => a === 'read' || draft.actions.includes(a))
  return {
    expectedPolicyVersion: conn.policyVersion,
    actions,
    publicationMode: draft.mode,
    publicationIds: draft.mode === 'selected' ? draft.ids : [],
    outlets: actions.includes('publish') ? conn.outlets.filter((o) => draft.outlets.includes(o)) : [],
  }
}

const ACTION_WORDS: Record<McpAction, string> = { read: 'read', write: 'write', publish: 'publish' }
const OUTLET_NAMES: Record<McpOutlet, string> = { linkedin: 'LinkedIn', twitter: 'X' }

/** "Can read, write and publish · shares to LinkedIn" */
export function accessLine(conn: McpConnectionInfo): string {
  const words = conn.actions.map((a) => ACTION_WORDS[a])
  const can = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0] ?? 'nothing'
  const verb = conn.state === 'revoked' ? 'Could' : conn.state === 'pending' ? 'Asked to' : 'Can'
  const shares = conn.outlets.length ? ` · shares to ${conn.outlets.map((o) => OUTLET_NAMES[o]).join(' and ')}` : ''
  return `${verb} ${can}${shares}`
}

/**
 * "All your blogs, now and later" or the blogs it can reach. Without the blog
 * list (`blogs` null: loading or failed) it counts them rather than say "No
 * blogs", which would understate its access.
 */
export function blogsLine(conn: McpConnectionInfo, blogs: readonly Named[] | null): string {
  if (conn.publicationMode === 'all') return 'All your blogs, now and later'
  const count = (n: number) => `${n} blog${n === 1 ? '' : 's'}`
  if (!blogs) return count(conn.publicationIds.length)
  const names = new Map(blogs.map((b) => [b.id, b.name]))
  const reach = conn.publicationIds.map((id) => names.get(id)).filter((n): n is string => !!n)
  return reach.length ? reach.join(', ') : 'No blogs'
}

export const OUTLET_LABEL = OUTLET_NAMES
