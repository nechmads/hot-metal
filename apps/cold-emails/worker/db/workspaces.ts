import type { Profile, ProfileInput } from '../../shared/contract'
import { LIMITS, profileSchema } from '../../shared/contract'
import { randomToken, sha256 } from '../crypto'

export interface Workspace {
  id: string
  contactEmail: string | null
  owner: boolean
  /** A Hot Metal user's, asking through the app's API or an assistant. There is no browser, and nobody to email. */
  account: boolean
}

interface WorkspaceRow {
  id: string
  contact_email: string | null
  owner: number
}

export async function findWorkspace(db: D1Database, secret: string): Promise<Workspace | null> {
  const row = await db.prepare('SELECT id, contact_email, owner FROM workspaces WHERE secret_hash = ?').bind(await sha256(secret)).first<WorkspaceRow>()
  return row === null ? null : { id: row.id, contactEmail: row.contact_email, owner: row.owner === 1, account: false }
}

export async function createWorkspace(db: D1Database, visitorHash: string): Promise<{ workspace: Workspace; secret: string }> {
  const [id, secret] = [crypto.randomUUID(), randomToken()]
  await db.prepare('INSERT INTO workspaces (id, secret_hash, visitor_hash, created_at) VALUES (?, ?, ?, ?)').bind(id, await sha256(secret), visitorHash, Date.now()).run()
  return { workspace: { id, contactEmail: null, owner: false, account: false }, secret }
}

/** Stands where a browser's secret hash does. No cookie can hash to it, so it opens only through the service binding. */
export const accountKey = async (accountId: string): Promise<string> => `account:${await sha256(accountId)}`

export async function findAccountWorkspace(db: D1Database, key: string): Promise<Workspace | null> {
  const row = await db.prepare('SELECT id, contact_email, owner FROM workspaces WHERE secret_hash = ?').bind(key).first<WorkspaceRow>()
  return row === null ? null : { id: row.id, contactEmail: row.contact_email, owner: row.owner === 1, account: true }
}

export const isAccountWorkspace = async (db: D1Database, id: string): Promise<boolean> =>
  (await db.prepare("SELECT 1 FROM workspaces WHERE id = ? AND secret_hash LIKE 'account:%'").bind(id).first()) !== null

export async function openAccountWorkspace(db: D1Database, key: string): Promise<Workspace> {
  await db.prepare('INSERT OR IGNORE INTO workspaces (id, secret_hash, visitor_hash, created_at) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), key, key, Date.now()).run()
  return (await findAccountWorkspace(db, key))!
}

export const setContactEmail = (db: D1Database, id: string, email: string) => db.prepare('UPDATE workspaces SET contact_email = ? WHERE id = ?').bind(email, id).run()
export const makeOwner = (db: D1Database, id: string) => db.prepare('UPDATE workspaces SET owner = 1 WHERE id = ?').bind(id).run()

/** Whether this address is new to us. */
export const recordLead = async (db: D1Database, email: string): Promise<boolean> =>
  (await db.prepare('INSERT OR IGNORE INTO leads (email, created_at) VALUES (?, ?)').bind(email, Date.now()).run()).meta.changes > 0

interface ProfileRow {
  id: string
  kind: string
  label: string
  data: string
  updated_at: number
}

export async function listProfiles(db: D1Database, workspaceId: string): Promise<Profile[]> {
  const { results } = await db.prepare('SELECT id, kind, label, data, updated_at FROM profiles WHERE workspace_id = ? ORDER BY updated_at DESC').bind(workspaceId).all<ProfileRow>()
  return results.map((row) => ({ ...profileSchema.parse({ kind: row.kind, label: row.label, data: JSON.parse(row.data) }), id: row.id, updatedAt: row.updated_at }))
}

/** Saves a profile under its label: saving the same label again replaces it. Null when there are too many. */
export async function saveProfile(db: D1Database, workspaceId: string, input: ProfileInput): Promise<Profile | null> {
  const now = Date.now()
  const all = await listProfiles(db, workspaceId)
  const existing = all.find((profile) => profile.kind === input.kind && profile.label.toLowerCase() === input.label.toLowerCase())
  if (existing === undefined && all.length >= LIMITS.profiles) return null
  const id = existing?.id ?? crypto.randomUUID()
  await db
    .prepare(
      `INSERT INTO profiles (id, workspace_id, kind, label, data, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
       ON CONFLICT (id) DO UPDATE SET label = excluded.label, data = excluded.data, updated_at = excluded.updated_at`,
    )
    .bind(id, workspaceId, input.kind, input.label, JSON.stringify(input.data), now)
    .run()
  return { ...input, id, updatedAt: now }
}

export const deleteProfile = (db: D1Database, workspaceId: string, id: string) => db.prepare('DELETE FROM profiles WHERE id = ? AND workspace_id = ?').bind(id, workspaceId).run()
