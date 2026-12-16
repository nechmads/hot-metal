# Data Access Layer (DAL) Service

## Overview

The DAL (`services/data-layer`, `@hotmetal/data-layer`) is a Cloudflare Worker that owns the consolidated D1 database and exposes typed RPC methods via Service Bindings. Other services call the DAL instead of accessing D1 directly.

**Why:** Eliminates SQLITE_BUSY errors from concurrent D1 access, creates clean ownership boundaries, and enables multi-user authentication by centralizing all data operations.

## Architecture

```
writer-agent  ──┐
content-scout ──┼── Service Bindings (RPC) ──> DataLayer Worker ──> D1
publisher     ──┘
```

- **Single writer:** Only the DAL writes to D1. No more concurrent access issues.
- **Type-safe RPC:** Consumers import `Service<DataLayer>` for compile-time type checking.
- **Zero-hop:** Service Bindings are in-process calls, not HTTP requests.

## Directory Structure

```
services/data-layer/src/
  index.ts              # WorkerEntrypoint (thin delegation) + HTTP health check
  env.ts                # Env type (DB, TOKEN_ENCRYPTION_KEY)
  types.ts              # All input/output types (exported for consumers)
  domains/
    users.ts            # User CRUD + list
    sessions.ts         # Session CRUD + list/filter + countCompletedForWeek
    publications.ts     # Publication CRUD + scout scheduling queries
    topics.ts           # Topic CRUD by publication
    ideas.ts            # Idea CRUD + bulk create + counts + promote
    activity.ts         # Recent activity (sessions JOIN publications)
    audit-logs.ts       # Write audit log entries
    oauth-state.ts      # Store/validate OAuth CSRF state
    social-connections.ts   # Social connection CRUD + AES-GCM encryption
    webhook-secrets.ts      # Per-account webhook signing secret (encrypted)
    publication-outlets.ts  # Publication outlet mapping CRUD
    publication-tokens.ts   # Content API token CRUD + SHA-256 validation
```

## Domain File Pattern

Each domain file exports standalone functions that accept `D1Database` as the first argument:

```typescript
// domains/sessions.ts
export async function getSessionById(db: D1Database, id: string): Promise<Session | null> {
  const row = await db.prepare('SELECT * FROM sessions WHERE id = ?').bind(id).first<SessionRow>()
  return row ? mapRow(row) : null
}
```

The entrypoint class delegates to these functions:

```typescript
// index.ts
export class DataLayer extends WorkerEntrypoint<Env> {
  getSessionById(id: string) { return sessions.getSessionById(this.env.DB, id) }
  // ...
}
```

## Consuming the DAL

### 1. Add Service Binding to wrangler.jsonc

```jsonc
{
  "services": [{
    "binding": "DAL",
    "service": "hotmetal-data-layer"
  }]
}
```

### 2. Add to your Env type

```typescript
import type { DataLayer } from '@hotmetal/data-layer'

interface MyEnv {
  DAL: Service<DataLayer>
}
```

### 3. Call RPC methods

```typescript
const session = await env.DAL.getSessionById(id)
const publications = await env.DAL.listPublicationsByUser(userId)
await env.DAL.createIdea({ id, publicationId, title, angle, summary })
```

## Publication deletion

`deletePublication` preserves writing sessions. It clears session links to ideas
owned by the deleted publication (including sessions already detached or moved),
clears links to the publication, and deletes the publication in one atomic D1
batch. Topics and ideas then cascade; a database failure rolls back all session
changes. Both session foreign keys must be detached before the cascade.

Regression coverage: `apps/web/test/publication-deletion-dal.spec.ts` applies the
real migrations with foreign keys enabled and checks deletion and rollback.

## Database

The DAL owns the consolidated D1 database `hotmetal-writer-db` with these tables:

| Table | Source | Description |
|-------|--------|-------------|
| users | writer-agent | Platform users |
| sessions | writer-agent | Writing sessions |
| publications | writer-agent | Publication configs |
| topics | writer-agent | Publication topics |
| ideas | writer-agent | AI-generated ideas |
| audit_logs | publisher | Publish audit trail |
| oauth_state | publisher | OAuth CSRF protection |
| social_connections | new (multi-user) | User OAuth connections |
| publication_outlets | new (multi-user) | Publication-to-connection mapping |
| publication_tokens | new (multi-user) | Content API auth tokens |

Migrations live in `services/data-layer/migrations/` (0001-0028). Apply them
(`pnpm dal:migrate:remote`) before deploying code that reads new columns.

### Dashboard v2 additions (migration 0025)

- `sessions.ready_at` (epoch seconds, nullable): a draft written for the writer
  is waiting for review. `updateSession({ readyAt })` sets or clears it.
- `users.default_style_id` (nullable): the account's default voice.
  `updateUser({ defaultStyleId })` sets it; `deleteWritingStyle` clears it in
  the same batch that detaches publications and sessions from the style.
- `idx_publications_slug_unique`: a blog's slug is its address
  (`<slug>.hotmetalapp.com`), so it is unique across all accounts. Writes that
  hit it fail with `UNIQUE constraint failed: publications.slug`; the web
  Worker turns that into a 409.
- `listIdeasByPublications(ids, { status })`: ideas across several blogs,
  newest first, with the ID list bound as one JSON value.

Tests: `apps/web/test/dashboard-v2-dal.spec.ts` runs every migration on real
SQLite and covers each of these.

### First-publish time (migration 0026)

- `sessions.published_at` (epoch seconds, nullable): when the story first went
  live from Hot Metal. `updateSession` stamps it once, in the same UPDATE that
  gives the session its first `cms_post_id` (SQLite evaluates the SET
  expressions against the old row, so "first" is decided atomically). Later
  re-publishes, image changes, edits and archiving leave it alone. A session
  created with a `cmsPostId` (opened on a post that was already live) never
  gets one.
- `countCompletedForWeek` (RPC `countCompletedSessionsForWeek`, name kept for
  callers in other Workers) and the admission SQL in `reserveMcpGenerationJob`
  count `published_at >= weekStart`, regardless of status: an update doesn't
  use a slot, and a deleted story keeps the slot of the week it went live.
  Before this they counted `status = 'completed' AND updated_at >= weekStart`,
  so any edit moved an old post into this week and archiving freed a slot.
- Why a column rather than counting distinct `cms_post_id`s: no existing
  column holds the publish time (`created_at` is when writing started,
  `updated_at` moves on every edit), so "first seen this week" needs a stored
  timestamp either way.
- Backfill (only the current week can matter, since checks look back to
  Monday): live (`completed`) stories with a post get `updated_at`, which is
  exactly what was counted before. Archived rows stay NULL, as the old count
  ignored them too, and a deleted publish can't be told apart from a deleted
  edit session opened on an existing post. So deploy-week counts stay as they
  were, except a `completed` session with no post link (reachable through
  `PATCH /api/sessions/:id`), which was never a publish and stops counting.
  `idx_sessions_publication_published` serves the count.

Tests: `apps/web/test/publish-quota-dal.spec.ts` (migrations on real SQLite,
including the backfill) and the quota cases in `generation-bl.spec.ts` /
`generation-jobs-dal.spec.ts`.

### Webhook signing secret (migration 0028)

- `users.webhook_secret` (TEXT, nullable): the account's secret for signing
  Agents API webhooks (`X-HotMetal-Signature`, HMAC-SHA256 of the raw body).
  Stored AES-GCM encrypted with `TOKEN_ENCRYPTION_KEY` (`src/crypto.ts`,
  `ivHex:ciphertextHex`); the plaintext is `whsec_` + 64 hex characters.
- `getOrCreateWebhookSecret(userId)` makes it on first use (the Settings card's
  Show or the first webhook). Two first uses at once agree: the write only
  lands `WHERE webhook_secret IS NULL`, and both read back what was stored.
  `rotateWebhookSecret(userId)` overwrites it. Both return null for an unknown
  user.
- `users.ts` `mapRow` lists its fields, so `getUserById` and friends never
  return the secret. Only the Clerk routes `GET /api/webhook-secret` and
  `POST /api/webhook-secret/rotate` and webhook delivery read it.
- Deploy order: apply the migration remotely, then deploy the data layer, then
  web. Web first would make every webhook delivery fail (missing RPC).

Tests: `apps/web/test/webhook-secrets-dal.spec.ts`.

## Secrets

Set via `wrangler secret put`:
- `TOKEN_ENCRYPTION_KEY` — 64-character hex string (256-bit AES-GCM key) for encrypting OAuth tokens in `social_connections`, CMS tokens on publications, and `users.webhook_secret`

## Local Development

```bash
# Apply migrations locally
cd services/data-layer
pnpm db:migrate:local

# Run the DAL (must be running for other services to work)
pnpm dev
```

The DAL must be running for any service that uses Service Bindings to it. Start it before writer-agent, content-scout, or publisher.


### Bulk idea cleanup

`dismissIdeasByPublications(ids)` updates New/Reviewed ideas and returns the row
count. `deleteIdeasByPublications(ids)` clears `sessions.idea_id` for ideas in
scope, then deletes all matching ideas in one D1 batch and returns the deleted
idea count. Both accept a complete, authorized publication-ID list from the BL;
empty scope is a no-op. JSON-bound ID lists keep the SQL bind count fixed.
Writing sessions and publication links survive; any batch failure rolls back
session detachment and deletion. Regression tests in
`apps/web/test/ideas-bulk-dal.spec.ts` execute the real migrations with foreign
keys enabled, including moved/detached sessions and forced rollback.
