import type {
	Session,
	SessionStatus,
	CreateSessionInput,
	UpdateSessionInput,
	ListSessionsFilters,
} from '../types'

interface SessionRow {
	id: string
	user_id: string
	title: string | null
	status: string
	current_draft_version: number
	cms_post_id: string | null
	publication_id: string | null
	mcp_connection_id: string | null
	idea_id: string | null
	seed_context: string | null
	featured_image_url: string | null
	style_id: string | null
	ready_at: number | null
	published_at: number | null
	created_at: number
	updated_at: number
}

function mapRow(row: SessionRow): Session {
	return {
		id: row.id,
		userId: row.user_id,
		title: row.title,
		status: row.status as SessionStatus,
		currentDraftVersion: row.current_draft_version,
		cmsPostId: row.cms_post_id,
		publicationId: row.publication_id,
		mcpConnectionId: row.mcp_connection_id,
		ideaId: row.idea_id,
		seedContext: row.seed_context,
		featuredImageUrl: row.featured_image_url,
		styleId: row.style_id ?? null,
		readyAt: row.ready_at ?? null,
		publishedAt: row.published_at ?? null,
		createdAt: row.created_at,
		updatedAt: row.updated_at,
	}
}

export async function createSession(db: D1Database, data: CreateSessionInput): Promise<Session> {
	const now = Math.floor(Date.now() / 1000)
	const title = data.title?.trim() || null

	const result = await db
		.prepare(
			`INSERT INTO sessions (id, user_id, title, status, current_draft_version,
			 cms_post_id, publication_id, idea_id, seed_context, style_id, mcp_connection_id, created_at, updated_at)
			 SELECT ?, ?, ?, 'active', 0, ?, ?, ?, ?, ?, ?, ?, ?
			 WHERE ? IS NULL OR EXISTS (
			   SELECT 1 FROM mcp_connections WHERE id = ? AND user_id = ?
			 )`
		)
		.bind(
			data.id,
			data.userId,
			title,
			data.cmsPostId ?? null,
			data.publicationId ?? null,
			data.ideaId ?? null,
			data.seedContext ?? null,
			data.styleId ?? null,
			data.mcpConnectionId ?? null,
			now,
			now,
			data.mcpConnectionId ?? null,
			data.mcpConnectionId ?? null,
			data.userId
		)
		.run()

	if (result.meta.changes !== 1) {
		throw new Error('MCP connection does not belong to the session owner')
	}

	return {
		id: data.id,
		userId: data.userId,
		title,
		status: 'active',
		currentDraftVersion: 0,
		cmsPostId: data.cmsPostId ?? null,
		publicationId: data.publicationId ?? null,
		mcpConnectionId: data.mcpConnectionId ?? null,
		ideaId: data.ideaId ?? null,
		seedContext: data.seedContext ?? null,
		featuredImageUrl: null,
		styleId: data.styleId ?? null,
		readyAt: null,
		publishedAt: null,
		createdAt: now,
		updatedAt: now,
	}
}

export async function getSessionById(db: D1Database, id: string): Promise<Session | null> {
	// Authorization must observe current publication attachment and immutable origin.
	const row = await db.withSession('first-primary')
		.prepare('SELECT * FROM sessions WHERE id = ?')
		.bind(id)
		.first<SessionRow>()
	return row ? mapRow(row) : null
}

export async function listSessions(db: D1Database, filters?: ListSessionsFilters): Promise<Session[]> {
	let query = 'SELECT * FROM sessions'
	const conditions: string[] = []
	const bindings: string[] = []

	if (filters?.userId) {
		conditions.push('user_id = ?')
		bindings.push(filters.userId)
	}
	if (filters?.status) {
		conditions.push('status = ?')
		bindings.push(filters.status)
	}
	if (filters?.publicationId) {
		conditions.push('publication_id = ?')
		bindings.push(filters.publicationId)
	}

	if (conditions.length > 0) {
		query += ' WHERE ' + conditions.join(' AND ')
	}
	query += ' ORDER BY updated_at DESC'

	const stmt = db.prepare(query)
	const bound = bindings.length > 0 ? stmt.bind(...bindings) : stmt
	const result = await bound.all<SessionRow>()

	return (result.results ?? []).map(mapRow)
}

export async function updateSession(
	db: D1Database,
	id: string,
	data: UpdateSessionInput
): Promise<Session | null> {
	const now = Math.floor(Date.now() / 1000)
	const sets: string[] = []
	const bindings: (string | number | null)[] = []

	if (data.title !== undefined) {
		sets.push('title = ?')
		bindings.push(data.title)
	}
	if (data.status !== undefined) {
		sets.push('status = ?')
		bindings.push(data.status)
	}
	if (data.currentDraftVersion !== undefined) {
		sets.push('current_draft_version = ?')
		bindings.push(data.currentDraftVersion)
	}
	if (data.cmsPostId !== undefined) {
		sets.push('cms_post_id = ?')
		bindings.push(data.cmsPostId)
	}
	if (data.cmsPostId) {
		// The first post link is the first publish: stamp it once. SQLite reads
		// the old row on the right-hand side, so a re-publish or an update of a
		// live post (the link is already there) keeps the original time, and a
		// session opened on an existing post (created with its link) gets none.
		sets.push('published_at = CASE WHEN cms_post_id IS NULL AND published_at IS NULL THEN ? ELSE published_at END')
		bindings.push(now)
	}
	if (data.publicationId !== undefined) {
		sets.push('publication_id = ?')
		bindings.push(data.publicationId)
	}
	if (data.ideaId !== undefined) {
		sets.push('idea_id = ?')
		bindings.push(data.ideaId)
	}
	if (data.seedContext !== undefined) {
		sets.push('seed_context = ?')
		bindings.push(data.seedContext)
	}
	if (data.featuredImageUrl !== undefined) {
		sets.push('featured_image_url = ?')
		bindings.push(data.featuredImageUrl)
	}
	if (data.styleId !== undefined) {
		sets.push('style_id = ?')
		bindings.push(data.styleId)
	}
	if (data.readyAt !== undefined) {
		sets.push('ready_at = ?')
		bindings.push(data.readyAt)
	}

	if (sets.length === 0) return getSessionById(db, id)

	// Opening a ready draft clears ready_at. That is reading, not writing, so it
	// must not move the story up the list.
	const onlyClearsReady = sets.length === 1 && data.readyAt === null
	if (!onlyClearsReady) {
		sets.push('updated_at = ?')
		bindings.push(now)
	}
	bindings.push(id)

	await db
		.prepare(`UPDATE sessions SET ${sets.join(', ')} WHERE id = ?`)
		.bind(...bindings)
		.run()

	return getSessionById(db, id)
}

/**
 * Drafts written from an idea since `weekStart` that are not published yet and
 * not deleted: what Autopilot has written that is still waiting for review.
 * Autopilot's weekly cadence counts these alongside published stories, so the
 * "write a draft for my review" mode doesn't write a new draft on every run.
 * The plan's publish quota does not use this; only publishing uses a slot.
 */
export async function countUnpublishedIdeaDraftsForWeek(
	db: D1Database,
	publicationId: string,
	weekStart: number
): Promise<number> {
	const row = await db
		.prepare(
			`SELECT COUNT(*) as count FROM sessions
			 WHERE publication_id = ? AND created_at >= ?
			   AND idea_id IS NOT NULL AND published_at IS NULL
			   AND current_draft_version > 0 AND status != 'archived'`
		)
		.bind(publicationId, weekStart)
		.first<{ count: number }>()

	return row?.count ?? 0
}

/**
 * Stories this blog first published at or after `weekStart`: the weekly
 * publish quota. Counted by `published_at`, so editing a live post doesn't use
 * a slot and deleting (archiving) one doesn't free it. The name predates that
 * and is kept because other Workers call it over RPC.
 */
export async function countCompletedForWeek(
	db: D1Database,
	publicationId: string,
	weekStart: number
): Promise<number> {
	const row = await db
		.prepare(
			`SELECT COUNT(*) as count FROM sessions
			 WHERE publication_id = ? AND published_at >= ?`
		)
		.bind(publicationId, weekStart)
		.first<{ count: number }>()

	return row?.count ?? 0
}
