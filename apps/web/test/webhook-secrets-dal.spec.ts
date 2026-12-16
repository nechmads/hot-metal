import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  getOrCreateWebhookSecret,
  rotateWebhookSecret,
} from '../../../services/data-layer/src/domains/webhook-secrets'
import { getUserById } from '../../../services/data-layer/src/domains/users'
import { createSqliteD1 } from './helpers/sqlite-d1'

const migrations = resolve(import.meta.dirname, '../../../services/data-layer/migrations')
const KEY = '00'.repeat(32)

describe('account webhook secrets (migration 0028)', () => {
  let f: ReturnType<typeof createSqliteD1>
  beforeEach(() => {
    f = createSqliteD1()
    for (const file of readdirSync(migrations).filter((n) => n.endsWith('.sql')).sort())
      f.sql.exec(readFileSync(resolve(migrations, file), 'utf8'))
    f.sql.exec(`INSERT INTO users(id,email,name) VALUES ('owner','owner@example.test','Owner')`)
  })
  afterEach(() => f.sql.close())
  const stored = () =>
    (f.sql.prepare(`SELECT webhook_secret FROM users WHERE id = 'owner'`).get() as { webhook_secret: string | null })
      .webhook_secret

  it('makes a secret on first use and keeps returning it', async () => {
    expect(stored()).toBeNull()
    const first = await getOrCreateWebhookSecret(f.db, 'owner', KEY)
    expect(first).toMatch(/^whsec_[0-9a-f]{64}$/)
    expect(await getOrCreateWebhookSecret(f.db, 'owner', KEY)).toBe(first)
  })

  it('stores it encrypted and never exposes it on the user record', async () => {
    const secret = await getOrCreateWebhookSecret(f.db, 'owner', KEY)
    expect(stored()).not.toContain(secret!)
    expect(stored()).toMatch(/^[0-9a-f]+:[0-9a-f]+$/)
    expect(JSON.stringify(await getUserById(f.db, 'owner'))).not.toContain('whsec_')
  })

  it('rotating replaces the secret for every later read', async () => {
    const before = await getOrCreateWebhookSecret(f.db, 'owner', KEY)
    const after = await rotateWebhookSecret(f.db, 'owner', KEY)
    expect(after).toMatch(/^whsec_/)
    expect(after).not.toBe(before)
    expect(await getOrCreateWebhookSecret(f.db, 'owner', KEY)).toBe(after)
  })

  it('returns null for an unknown account', async () => {
    expect(await getOrCreateWebhookSecret(f.db, 'nobody', KEY)).toBeNull()
    expect(await rotateWebhookSecret(f.db, 'nobody', KEY)).toBeNull()
  })
})
