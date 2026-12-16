import { decryptSecret, encryptSecret } from '../crypto'

/** Prefix that makes a webhook secret recognizable, as API keys start with `hm_`. */
const PREFIX = 'whsec_'
const SECRET_BYTES = 32

function newSecret(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(SECRET_BYTES))
	return PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function readSecret(db: D1Database, userId: string, encryptionKeyHex: string): Promise<string | null | undefined> {
	const row = await db
		.prepare('SELECT webhook_secret FROM users WHERE id = ?')
		.bind(userId)
		.first<{ webhook_secret: string | null }>()
	if (!row) return undefined
	return row.webhook_secret ? decryptSecret(row.webhook_secret, encryptionKeyHex) : null
}

/**
 * The account's webhook signing secret, made on first use. Returns null when
 * the user doesn't exist. Two first uses at once both end up with the same
 * secret: only the first write lands (`webhook_secret IS NULL`), and both read
 * back what was stored.
 */
export async function getOrCreateWebhookSecret(
	db: D1Database,
	userId: string,
	encryptionKeyHex: string
): Promise<string | null> {
	const existing = await readSecret(db, userId, encryptionKeyHex)
	if (existing === undefined) return null
	if (existing) return existing
	await db
		.prepare('UPDATE users SET webhook_secret = ? WHERE id = ? AND webhook_secret IS NULL')
		.bind(await encryptSecret(newSecret(), encryptionKeyHex), userId)
		.run()
	return (await readSecret(db, userId, encryptionKeyHex)) ?? null
}

/**
 * Replace the account's webhook secret. Takes effect at once: webhooks sent
 * after this are signed with the new secret only. Returns null when the user
 * doesn't exist.
 */
export async function rotateWebhookSecret(
	db: D1Database,
	userId: string,
	encryptionKeyHex: string
): Promise<string | null> {
	const secret = newSecret()
	const result = await db
		.prepare('UPDATE users SET webhook_secret = ? WHERE id = ?')
		.bind(await encryptSecret(secret, encryptionKeyHex), userId)
		.run()
	return result.meta.changes > 0 ? secret : null
}
