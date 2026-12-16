import { Hono } from 'hono'
import type { AppEnv } from '../server'

const apiKeys = new Hono<AppEnv>()

/** List all active API keys for the authenticated user. */
apiKeys.get('/api-keys', async (c) => {
	const userId = c.get('userId')
	const keys = await c.env.DAL.listUserApiKeys(userId)
	return c.json({
		data: keys.map((k) => ({
			id: k.id,
			label: k.label,
			lastFour: k.lastFour,
			lastUsedAt: k.lastUsedAt,
			createdAt: k.createdAt,
		})),
	})
})

/** Create a new API key. Returns the raw token only once. */
apiKeys.post('/api-keys', async (c) => {
	const userId = c.get('userId')

	// Cap at 10 active keys per user
	const existing = await c.env.DAL.listUserApiKeys(userId)
	if (existing.length >= 10) {
		return c.json({ error: 'Maximum of 10 active API keys allowed. Revoke an existing key first.' }, 400)
	}

	const body = await c.req.json().catch(() => ({})) as Record<string, unknown>
	const label = typeof body.label === 'string' ? body.label.trim().slice(0, 100) : undefined

	const result = await c.env.DAL.createUserApiKey(userId, label)

	return c.json({
		id: result.key.id,
		label: result.key.label,
		lastFour: result.key.lastFour,
		createdAt: result.key.createdAt,
		rawToken: result.rawToken,
	}, 201)
})

/** Revoke an API key. */
apiKeys.delete('/api-keys/:id', async (c) => {
	const userId = c.get('userId')
	const id = c.req.param('id')

	const revoked = await c.env.DAL.revokeUserApiKey(id, userId)
	if (!revoked) {
		return c.json({ error: 'API key not found' }, 404)
	}

	return c.json({ success: true })
})

/**
 * The account's webhook signing secret, made on first request. Webhooks the
 * Agents API sends carry `X-HotMetal-Signature`: HMAC-SHA256 of the raw body
 * with this secret. Signed-in users only (this router sits under Clerk auth),
 * so an API key can't read or rotate it.
 */
apiKeys.get('/webhook-secret', async (c) => {
	const secret = await c.env.DAL.getOrCreateWebhookSecret(c.get('userId'))
	if (!secret) return c.json({ error: 'User not found' }, 404)
	c.header('Cache-Control', 'no-store')
	return c.json({ secret })
})

/** Replace the webhook signing secret. Webhooks sent after this use the new one only. */
apiKeys.post('/webhook-secret/rotate', async (c) => {
	const secret = await c.env.DAL.rotateWebhookSecret(c.get('userId'))
	if (!secret) return c.json({ error: 'User not found' }, 404)
	c.header('Cache-Control', 'no-store')
	return c.json({ secret })
})

export default apiKeys
