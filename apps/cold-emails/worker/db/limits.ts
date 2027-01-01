import { sha256 } from '../crypto'
import type { Env } from '../env'

const DAY_MS = 24 * 60 * 60_000
const NEW_WORKSPACES_PER_VISITOR = 20

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10)

/** One household or office: an IPv6 user has a whole /64 to take addresses from. */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip
  const [head = '', tail] = ip.toLowerCase().split('::')
  const left = head.split(':').filter(Boolean)
  const right = tail?.split(':').filter(Boolean) ?? []
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')
}

export interface Visitor {
  hash: string
  /** The same visitor under yesterday's salt. */
  before: string
}

/** Counts a visitor for a day without keeping their address: the salts it is hashed with are random, and deleted after a day. */
export async function identifyVisitor(db: D1Database, ip: string): Promise<Visitor> {
  const [today, yesterday] = [dayOf(Date.now()), dayOf(Date.now() - DAY_MS)]
  const create = db.prepare('INSERT OR IGNORE INTO daily_salts (day, salt) VALUES (?, ?)')
  await db.batch([
    create.bind(today, crypto.randomUUID()),
    create.bind(yesterday, crypto.randomUUID()),
    db.prepare('DELETE FROM daily_salts WHERE day < ?').bind(yesterday),
  ])
  const { results } = await db.prepare('SELECT day, salt FROM daily_salts').all<{ day: string; salt: string }>()
  const hash = (day: string) => sha256(`${results.find((row) => row.day === day)!.salt}:${networkOf(ip)}`)
  return { hash: await hash(today), before: await hash(yesterday) }
}

export async function hasTooManyWorkspaces(db: D1Database, visitor: Visitor): Promise<boolean> {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM workspaces WHERE visitor_hash IN (?, ?)').bind(visitor.hash, visitor.before).first<{ n: number }>()
  return (row?.n ?? 0) >= NEW_WORKSPACES_PER_VISITOR
}

// ── Runs ────────────────────────────────────────────────────────────────────────

export const insertRun = (db: D1Database, id: string, visitor: Visitor, emailHash: string | null, reservedMicroUsd: number) =>
  db.prepare('INSERT INTO runs (id, visitor_hash, email_hash, reserved_micro_usd, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, visitor.hash, emailHash, reservedMicroUsd, Date.now()).run()

/** For a run that was refused, and so never cost anything. */
export const removeRun = (db: D1Database, id: string) => db.prepare('DELETE FROM runs WHERE id = ?').bind(id).run()

/** Every call to a model, those that failed included. */
export const addSpending = (db: D1Database, id: string, microUsd: number) => db.prepare('UPDATE runs SET spent_micro_usd = spent_micro_usd + ? WHERE id = ?').bind(microUsd, id).run()

export const settleRun = (db: D1Database, id: string) => db.prepare('UPDATE runs SET settled = 1 WHERE id = ?').bind(id).run()

export type LimitHit = 'visitor' | 'email' | 'everyone'

/** Counted after the run is inserted, itself included, so that a burst of requests can't all pass at once. */
export async function checkLimits(env: Env, visitor: Visitor, emailHash: string | null, perVisitor: string): Promise<LimitHit | null> {
  const counts = await env.DB.prepare(
    `SELECT COUNT(*) AS everyone,
       COALESCE(SUM(visitor_hash IN (?1, ?2)), 0) AS visitor,
       COALESCE(SUM(email_hash = ?3), 0) AS email,
       COALESCE(SUM(CASE WHEN settled = 1 THEN spent_micro_usd ELSE MAX(reserved_micro_usd, spent_micro_usd) END), 0) AS spent
     FROM runs WHERE created_at > ?4`,
  )
    .bind(visitor.hash, visitor.before, emailHash ?? '', Date.now() - DAY_MS)
    .first<{ everyone: number; visitor: number; email: number; spent: number }>()
  if (counts === null) return null
  if (counts.visitor > Number(perVisitor)) return 'visitor'
  if (counts.email > Number(env.DAILY_SESSIONS_PER_EMAIL)) return 'email'
  if (counts.everyone > Number(env.DAILY_SESSIONS) || counts.spent > Number(env.DAILY_BUDGET_USD) * 1_000_000) return 'everyone'
  return null
}
