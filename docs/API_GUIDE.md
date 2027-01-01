# Hot Metal Agents API — guide

> The public REST API. It is what an external agent, script, or integration uses
> to drive Hot Metal: manage publications and topics, have the writer agent
> draft a post, publish one, or store a post you wrote yourself.
>
> Machine-readable spec: `GET https://hotmetalapp.com/agents-api/v1/openapi.json`
> (served unauthenticated from `apps/web/src/agents-api/v1/openapi-spec.ts`).
> Postman: `postman/Hot_Metal_Agents_API.postman_collection.json`.

For consumer assistants, the separate [OAuth MCP connector](mcp.md) uses the same BL with publication grants. Its [HTTP/OpenAPI contract](mcp-openapi.json) and [Postman collection](../postman/Hot_Metal_MCP.postman_collection.json) cover consent, connection management and OAuth. Production MCP is enabled; hosted discovery/OAuth startup checks passed, while signed-in consumer and deployed generation recovery checks remain pending.

## Basics

| | |
| --- | --- |
| Base URL | `https://hotmetalapp.com/agents-api/v1` |
| Auth | `Authorization: Bearer hm_...` — create a key in the Hot Metal dashboard |
| Content type | `application/json` |
| CORS | open (`*`) |

Every response uses one of two envelopes:

```jsonc
{ "data": ... }                                   // success
{ "error": "Human-readable message", "code": "VALIDATION_ERROR" }   // failure
```

Error codes: `VALIDATION_ERROR` (400), `NOT_FOUND` (404), `FORBIDDEN` (403),
`CONFLICT` (409), `QUOTA_EXCEEDED` (403, plus `limit` / `current` /
`upgradeEmail`), `INVALID_JSON` (400), `CMS_NOT_READY` (409),
`CMS_UNAVAILABLE` (502), `CMS_ERROR` (502, the CMS is unreachable),
`CMS_REQUEST_REJECTED` (500, the CMS refused the write — report it),
`INTERNAL_ERROR` (500), `RATE_LIMITED` (429), `PAYLOAD_TOO_LARGE` (413), `SERVICE_UNAVAILABLE` (503), `BAD_GATEWAY` (502), `PUBLISH_UNKNOWN` (502). A `PUBLISH_UNKNOWN` outcome requires checking the publication before retrying.

Requests without a valid `Bearer hm_` key get 401.

## Two ways to create a post

This is the thing to understand before anything else, because the API supports
both and they are genuinely different:

1. **Let the writer agent write it** — `POST /publications/{id}/drafts/generate`
   gives it a title and instructions; it researches, writes, and cites. You then
   review the draft and call `POST /sessions/{id}/publish`. This is metered by
   the weekly post quota, because generation is the expensive part.
2. **Bring your own text** — `POST /publications/{id}/posts` stores a finished
   post exactly as you wrote it. No agent, no session, no quota.

Route (2) is also how existing content is imported, because it accepts
`publishedAt` and will backdate the post.

## Posts

### `GET /publications/{id}/posts`

Published posts for the publication, newest first. Page with `?limit=` (1–100,
default 50 — both CMS backends cap at 100) and `?offset=`; the response carries
`meta: { limit, offset }`. Returns `{ "data": [] }` when the publication has no
CMS record yet.

### `POST /publications/{id}/posts` — create a post you wrote

Only `title` and `markdown` are required.

```bash
curl -X POST https://hotmetalapp.com/agents-api/v1/publications/$PUB_ID/posts \
  -H "Authorization: Bearer $HM_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "title": "What I learned shipping a CMS migration",
    "markdown": "## The setup\n\nWe had two CMSs and one weekend...",
    "slug": "shipping-a-cms-migration",
    "status": "published",
    "publishedAt": "2026-02-14T09:00:00Z",
    "excerpt": "Two CMSs, one weekend, and a lesson about publish dates.",
    "tags": "engineering,migrations"
  }'
```

Returns `201` with the created post under `data`.

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | **Required.** |
| `markdown` | string | **Required.** The body. Rendered to HTML on write, so the stored HTML and Markdown never drift. |
| `slug` | string | Defaults to a slugified `title`. Lowercase alphanumeric words separated by single dashes. |
| `status` | `draft` \| `published` | Default `published`. |
| `publishedAt` | ISO 8601 | Defaults to now for a published post; ignored for a draft. **Set this when importing existing content** or the whole archive dates to today. |
| `author` | string | Defaults to the publication's default author. |
| `subtitle`, `hook`, `excerpt` | string | Optional. |
| `tags`, `topics` | string | Comma-separated. |
| `featuredImage`, `ogImage` | URL | Absolute URLs. Images are not re-hosted. |
| `seoTitle`, `seoDescription`, `canonicalUrl` | string | Optional. |
| `citations` | array | Each entry needs `url` and `title`; may add `publisher`, `accessedAt`, `excerpt`. |

Failure modes worth handling:

- `400 VALIDATION_ERROR` — missing/blank `title` or `markdown`, a `slug` that
  isn't in the required shape, an unparseable `publishedAt`, a `status` other
  than `draft`/`published`, or a malformed `citations` entry.
- `409 CONFLICT` — a post with that slug already exists in this publication.
  Pick another slug, or `PATCH` the existing post. Two requests racing on the
  same slug can both pass the check, in which case the CMS rejects the loser and
  you still get a 409.
- `409 CMS_NOT_READY` — the publication's dedicated blog is still provisioning.
- `502 CMS_UNAVAILABLE` — the publication has no CMS record yet and one could
  not be created. Transient; retry.
- `404 NOT_FOUND` — the publication doesn't exist or isn't yours.

### `PATCH /publications/{id}/posts/{postId}` — update a post

Every field is optional and only what you send changes. At least one updatable
field is required (otherwise `400`).

```bash
curl -X PATCH https://hotmetalapp.com/agents-api/v1/publications/$PUB_ID/posts/$POST_ID \
  -H "Authorization: Bearer $HM_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{ "markdown": "## The setup\n\nCorrected version...", "status": "published" }'
```

Behaviour worth knowing:

- Sending `markdown` re-renders the stored HTML from it.
- Promoting a `draft` to `published` stamps the current time, unless you send
  `publishedAt` or the post already carries one.
- Changing `slug` changes the post's public URL. Old links will 404 — the
  platform does not add a redirect for you.
- `postId` is the CMS post id from `listPosts` / `createPost`, not the Hot Metal
  publication id.
- Sending `null` or `""` for an optional field is a **no-op**, not a clear —
  there is currently no way to blank a field once set.
- `title` is capped at 500 characters, `markdown` at 500,000, every other text
  field at 5,000, and `citations` at 200 entries.

### Quota

Posts created through `POST .../posts` are **not** metered. The weekly
`postsPerWeekPerPublication` limit (Creator 3, Growth 10, Enterprise unlimited)
counts writer-agent sessions, because that is where the cost is. Text you supply
yourself is free to store.

A session counts in the week it **first went live** (its `published_at`, set
once when it first gets a post link; weeks start Monday 00:00 UTC). So:

- updating a live post (`POST /sessions/{id}/publish` again, a new cover image,
  a revision) never uses a slot, and isn't refused when the week is full;
- deleting (archiving) a story published this week doesn't give its slot back;
- a session opened on a post that was already live doesn't count.

## Topics

Both topic HTTP surfaces now call the same business-layer operations. Ownership,
current-tier quota checks, trimming/defaults, and semantic field validation are
shared; each surface preserves its established response format. OAuth MCP now
uses these same operations with live publication/action grants; see [the connector guide](mcp.md).

| Surface | Base URL | Authentication |
|---|---|---|
| Public Agents API | `https://hotmetalapp.com/agents-api/v1` | `Authorization: Bearer hm_...` |
| Dashboard HTTP API | `https://hotmetalapp.com/api` | `Authorization: Bearer <current Clerk JWT>` |

Send `Accept: application/json`; POST/PATCH also send `Content-Type: application/json`.
The following paths are relative to the chosen base. `pubId` is the publication UUID;
`id` is the topic UUID. There are no query parameters on these endpoints.

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/publications/{pubId}/topics` | None | 200, `{ "data": [topic, ...] }` on both surfaces |
| POST | `/publications/{pubId}/topics` | JSON object with required `name` | 201, `{ "data": topic }` publicly; unwrapped `topic` in dashboard |
| PATCH | `/topics/{id}` | JSON object; all fields optional; `{}` is valid | 200, `{ "data": topic }` publicly; unwrapped `topic` in dashboard |
| DELETE | `/topics/{id}` | None | 200, `{ "data": { "deleted": true } }` publicly; `{ "deleted": true }` in dashboard |

GET returns all active and inactive topics, ordered by descending priority then
creation time; an empty publication returns `{ "data": [] }`. Topic results have
`id`, `publicationId`, `name`, nullable `description`, `priority`, boolean `isActive`,
and `createdAt`/`updatedAt` as Unix seconds. New topics start active.

| Body field | POST | PATCH |
|---|---|---|
| `name` | Required string, trimmed and nonblank | Optional string, trimmed; empty string accepted; null/omitted is a no-op |
| `description` | Optional string, trimmed; null/omitted is stored as null | Optional string, preserved as supplied; null clears it; omitted is a no-op |
| `priority` | Optional integer 1/2/3, default 1 | Optional integer 1/2/3; omitted preserves it |
| `isActive` | Not a create input; starts true | Optional boolean; omitted preserves it |

Priority is 1 = Normal, 2 = High, 3 = Urgent. Numeric strings and null are not valid
priorities. POST/PATCH reject incorrect field types with 400; in particular,
`isActive: "false"` is not a boolean. Unknown fields are ignored.

Example public API create, update and delete:

```bash
curl "https://hotmetalapp.com/agents-api/v1/publications/$PUB_ID/topics" \
  -H "Authorization: Bearer $HM_API_KEY" -H 'Accept: application/json'

curl -X POST "https://hotmetalapp.com/agents-api/v1/publications/$PUB_ID/topics" \
  -H "Authorization: Bearer $HM_API_KEY" -H 'Content-Type: application/json' \
  -d '{"name":"AI in Software Engineering","description":"Practical implications for developers.","priority":2}'

curl -X PATCH "https://hotmetalapp.com/agents-api/v1/topics/$TOPIC_ID" \
  -H "Authorization: Bearer $HM_API_KEY" -H 'Content-Type: application/json' \
  -d '{"description":null,"priority":3,"isActive":false}'

curl -X DELETE "https://hotmetalapp.com/agents-api/v1/topics/$TOPIC_ID" \
  -H "Authorization: Bearer $HM_API_KEY" -H 'Accept: application/json'
```

Example POST response (dashboard returns the inner topic object):

```json
{
  "data": {
    "id": "c1d2e3f4-a5b6-4890-8def-1234567890ab",
    "publicationId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "name": "AI in Software Engineering",
    "description": "Practical implications for developers.",
    "priority": 2,
    "isActive": true,
    "createdAt": 1793264400,
    "updatedAt": 1793264400
  }
}
```

Topic failure contracts:

- **401:** missing, invalid or revoked credentials. Public requests need an `hm_`
  key; dashboard requests need a current Clerk user JWT.
- **400:** malformed/missing JSON uses public code `INVALID_JSON`; a non-object
  body (`null`, array or primitive) uses `VALIDATION_ERROR` before resource lookup.
  Invalid field types, blank/missing create name and priorities outside 1/2/3 also
  use `VALIDATION_ERROR`. These payloads now return 400 instead of TypeErrors or
  silently accepted incorrect values. Public example:
  `{ "error": "isActive must be a boolean", "code": "VALIDATION_ERROR" }`.
  Dashboard validation errors contain only `error`.
- **404:** list/create return `Publication not found` when the publication is
  missing or not owned. Update/delete return `Topic not found` for a missing
  topic. A missing/foreign parent yields public `Publication not found`, but
  dashboard `Topic not found`. Public failures include `code: "NOT_FOUND"`;
  dashboard failures contain only `error`. A guessed ID does not grant access.
- **403 on create:** quota checks use the current user's tier and active-topic
  count. Creator permits 3; Growth/Enterprise have no topic-count cap. Both
  surfaces name the plan (`Creator plan …`); match on `code`, not the text.

```json
{
  "error": "Creator plan allows up to 3 topics per publication",
  "code": "QUOTA_EXCEEDED",
  "limit": 3,
  "current": 3,
  "upgradeEmail": "hello@hotmetalapp.com"
}
```

Both quota responses carry those five fields. The dashboard changes only the
message to `Creator plan allows up to 3 topics per publication`. Examples for
both surfaces, including complete errors, are in the existing root Postman
collections. The refactor preserves their different success envelopes and legacy
message wording; consumers should use status/code instead of matching prose.

## Importing an existing archive

Because `publishedAt` is settable, moving a blog into a Hot Metal publication is
a read loop plus a write loop, with no direct CMS access needed — the platform
resolves each publication's CMS credentials server-side:

1. `GET /publications/{source}/posts?limit=100&offset=0` to read the source
   archive, advancing `offset` by 100 until a page comes back short.
2. Sort **oldest first** so insertion order matches chronology.
3. `POST /publications/{target}/posts` for each, passing the original
   `publishedAt` and the original `slug` to keep URLs stable.
4. Re-runnable: an already-imported post returns `409`, so a partial import
   resumes cleanly. Use `PATCH` to overwrite instead.

This works the same whether the target publication is on SonicJS or on its own
EmDash instance — see `docs/emdash-integration-guide.md` for that split.

## The rest of the surface

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/me` | The authenticated user (id, email, name, tier). |
| `GET` | `/publications` | List your publications. |
| `POST` | `/publications` | Create one. Metered by `publicationsPerUser`. Accepts `templateId` and `tagline`. `409` when the slug is taken or reserved. |
| `GET` | `/publications/{id}` | One publication, with its topics. |
| `PATCH` | `/publications/{id}` | Update name, slug, template, `tagline`, schedule, auto-publish mode. `409` when a new slug is taken or reserved. |
| `DELETE` | `/publications/{id}` | Delete it and its topics/ideas, preserving writing sessions (deprovisions a dedicated EmDash instance and releases its custom domain). |
| `GET` | `/publications/{pubId}/topics` | List topics. |
| `POST` | `/publications/{pubId}/topics` | Create one. Metered by `topicsPerPublication`. |
| `PATCH` / `DELETE` | `/topics/{id}` | Update or delete a topic. |
| `GET` | `/publications/{pubId}/ideas` | Ideas the content scout found. |
| `GET` | `/ideas/{id}` | One idea. |
| `GET` | `/styles` | Available writing styles. |
| `POST` | `/publications/{id}/drafts/generate` | Ask the writer agent for a draft. |
| `GET` | `/sessions/{id}` | Session status + draft summary. |
| `GET` | `/sessions/{id}/drafts/{version}` | A specific draft version. |
| `POST` | `/sessions/{id}/publish` | Publish a generated draft (and optionally syndicate). |
| `POST` | `/publications/{id}/scout/run` | Trigger the content scout now. |
| `POST` | `/cold-email-reviews` | Have the Cold Email Council review (and rewrite) a cold email. [More](#cold-email-reviews) |
| `GET` | `/cold-email-reviews/{id}` | The Council's result and each reviewer's. |

Full request/response schemas for all of these live in the OpenAPI document. Scout completion webhooks are unsupported: its legacy `webhookUrl` field is accepted/validated but does not deliver results. Omit it; query ideas after submission.

## Cold email reviews

Six reviewers read a cold email independently, then the Council settles their disagreements. Assistants get the same through the `reviewColdEmail` and `getColdEmailReview` MCP tools. How it works: [cold-email-council.md](cold-email-council.md).

**1. Start it.** `POST /cold-email-reviews` answers at once with `202`.

```bash
curl -X POST https://hotmetalapp.com/agents-api/v1/cold-email-reviews \
  -H "Authorization: Bearer hm_your_key" \
  -H "Content-Type: application/json" \
  -d '{"subject": "Stock counts", "body": "Hi Dana, ...", "rewrite": true, "goal": "A reply"}'
```

```json
{
  "data": {
    "reviewId": "k3J9xQ2mVb7TnR5cWz8LpY4sDf6HgA1e",
    "status": "working",
    "url": "https://coldemails.hotmetalapp.com/s/k3J9xQ2mVb7TnR5cWz8LpY4sDf6HgA1e"
  }
}
```

| Field | Type | |
| --- | --- | --- |
| `body` | string, required | The email, without the subject. Up to 6,000 characters |
| `subject` | string | Up to 300 |
| `rewrite` | boolean | Also write a better version: the Council's, and one by each reviewer. Default `false` |
| `offer` | string | What the sender offers. Up to 4,000 |
| `aboutRecipient` | string | What is known about the recipient, treated as true. Up to 4,000 |
| `goal` | string | What the email should lead to. Up to 1,500 |
| `emailType` | string | `first`, `follow_up` or `reply` |
| `instructions` | string | What to keep, avoid or respect. Up to 4,000 |

**2. Poll it.** `GET /cold-email-reviews/{id}`, about every 10 seconds; it takes 30 to 60. While `status` is `working`, every `result` is `null`. Then (one reviewer of six shown):

```json
{
  "data": {
    "reviewId": "k3J9xQ2mVb7TnR5cWz8LpY4sDf6HgA1e",
    "status": "done",
    "url": "https://coldemails.hotmetalapp.com/s/k3J9xQ2mVb7TnR5cWz8LpY4sDf6HgA1e",
    "score": 41,
    "council": {
      "status": "done",
      "result": {
        "verdict": "Lead with the stock count, not with yourself.",
        "changeLevel": "substantial",
        "strengths": [
          "It is short."
        ],
        "priorityChanges": [
          {
            "priority": "high",
            "title": "Cut the claim",
            "excerpt": "We are the leading stock-count platform",
            "reason": "Nothing supports it, and it is about you.",
            "suggestion": "Open with the count itself.",
            "action": "replace",
            "replacement": "Who counts the stock in your four shops today?"
          }
        ],
        "tradeoffs": [
          {
            "issue": "Whether to offer a call",
            "positions": [
              {
                "reviewer": "Josh Braun",
                "view": "Ask a question instead."
              }
            ],
            "decision": "Ask a question.",
            "reason": "A call is too much for a first email."
          }
        ],
        "missingContext": [
          "How they count stock today"
        ],
        "criticalFlags": [],
        "alternativeSubjects": [
          "Counting stock in four shops"
        ],
        "verifyBeforeSending": [
          "That Dana still runs operations"
        ],
        "rewrite": {
          "subject": "Counting stock",
          "body": "Hi Dana,\n\nWho counts the stock in your four shops today?\n\nSam",
          "changes": [
            {
              "change": "Opened with a question",
              "why": "It is about Dana, not about us."
            }
          ]
        }
      }
    },
    "reviewers": [
      {
        "id": "braun",
        "name": "Josh Braun",
        "lens": "Curiosity, no pressure",
        "status": "done",
        "score": 38,
        "result": {
          "assessment": "It asks for time before giving a reason.",
          "strengths": [
            "Plain greeting"
          ],
          "findings": [
            {
              "severity": "high",
              "excerpt": "I would love 30 minutes",
              "reason": "It asks for a lot too early.",
              "suggestion": "Ask something easy to answer.",
              "action": "replace",
              "replacement": "Is that a problem for you?"
            }
          ],
          "missingContext": [],
          "criticalFlags": [],
          "rewrite": {
            "subject": "Stock counts",
            "body": "Hi Dana,\n\nHow do your four shops count stock today?\n\nSam",
            "approach": "One easy question.",
            "assumptions": []
          }
        }
      }
    ]
  }
}
```

- `action` says what to do with the `excerpt`: `replace` it, `cut` it, or `ask`, when only the sender has the missing fact. Text in `[square brackets]` in a rewrite is such a fact.
- `score` measures the email against the rulebooks. It is not a predicted reply rate.
- A reviewer who failed has `status: "failed"` and no result; the rest still count.
- `url` shows the email and the same result as a page, to anyone with the link. It doesn't show `offer`, `aboutRecipient`, `goal` or `instructions`. A review can't be deleted through the API.
- The same request within ten minutes returns the same review.

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | The email is empty, or a field is wrong or too long |
| 404 | `NOT_FOUND` | No such review, or it belongs to another account |
| 413 | `PAYLOAD_TOO_LARGE` | Each field fits, but together they are too long (close to 20,000 characters) |
| 429 | `RATE_LIMITED` | The account used its 20 reviews in 24 hours |
| 503 | `SERVICE_UNAVAILABLE` | The Council can't be reached, or the shared daily budget is used |

## Templates

`PATCH /publications/{id}` accepts a `templateId` that selects the public blog
design. An unrecognised value is rejected with `400`.

| `templateId` | Design |
| --- | --- |
| `starter` | Clean, minimal, content-focused. The default. |
| `editorial` | Magazine-style: serif typography, drop caps, generous spacing. |
| `bold` | Tech-forward: geometric layout, thick borders, high contrast. |
| `press-machine` | A newspaper front page — ruled columns, a commanding lead headline, and a typographic date plate where a post has no image. |
| `one-signal` | A dark dispatch log — a numbered index instead of cards, with a long-form reading column. |
| `cover-stock` | Every post gets a typographic cover: a face-out bookshelf home page, and an article that opens on its own cover. |
| `horizon` | Time is the spine: a large date axis across the top, posts hung from their real dates, and only "now" in colour. |
| `poster` | The headline is the argument: the lead title fills the first screen, the archive is a wall of type, images appear only on hover. |

```bash
curl -X PATCH "$BASE/publications/$PUB_ID" \
  -H "Authorization: Bearer $HOTMETAL_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"templateId": "press-machine"}'
```

Two behaviours worth knowing before you switch:

- **The home page caps at 10 posts.** Every template after `bold` —
  `press-machine`, `one-signal`, `cover-stock`, `horizon` and `poster` — shows
  at most ten on the home page and then links to `/posts` for the full
  archive. The link only appears once a publication has more than ten
  published posts.
- **Every template renders on both frontends.** The EmDash fleet and the
  legacy frontend carry the same template set, so switching takes effect
  whichever one serves the publication.

## Internal provisioner API

The provisioner API is an operator/internal surface, not part of the public
`/agents-api/v1` contract. Every `/api/*` request uses
`Authorization: Bearer <API_KEY>`, where the token matches the provisioner's
write-only `API_KEY` secret.

### `POST /api/fleet/upgrade/plan` — inspect an EmDash rollout

Builds a read-only plan for the same release and tenant selection accepted by the
upgrade endpoint. It reads publication metadata plus the release and migration
manifests; it does not upload Workers, run migrations, or update publications.

The body requires exactly one of `publicationIds` (1–100 unique, non-empty strings)
or `all:true`, plus an optional `version` that defaults to
`EMDASH_BUNDLE_VERSION`:

```bash
curl -X POST "$PROVISIONER_URL/api/fleet/upgrade/plan" \
  -H "Authorization: Bearer $PROVISIONER_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"all":true,"version":"emdash-1.7.0-hotmetal.8650f6a76456"}'
```

The response includes target release/migration identity and a `planned[]` entry for
each operable tenant. Each entry contains the current version identity, an
`alreadyOnTarget` flag, `requiresMigrationBackup`, and the exact D1 database and R2
bucket identifiers needed to create recovery points. `failed[]` identifies ready
tenants whose stored resource metadata is incomplete; `skipped[]` describes explicit
IDs that do not resolve to a ready EmDash publication. Resolve failures before a
rollout. A `200` response only means planning succeeded; it does not authorize or
perform an upgrade.

### `POST /api/fleet/upgrade` — deploy an EmDash fleet release

Deploys one immutable tenant-bundle release to a canary list or all ready EmDash
publications. It does not rerun bootstrap or rotate PATs. After uploading each tenant
script, it invokes that tenant so pending EmDash migrations run and the new worker is
known to boot before its release metadata is updated.

Exactly one target selector is required:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `publicationIds` | `string[]` | One of | 1–100 unique explicit canary/batch IDs. Mutually exclusive with `all`. |
| `all` | `boolean` | One of | Must be `true`; targets every `emdash` + `ready` publication. Mutually exclusive with `publicationIds`. |
| `version` | `string` | No | Immutable R2 release, at most 128 characters. Defaults to `EMDASH_BUNDLE_VERSION`; allowed characters are letters, digits, `.`, `_`, `-`. |
| `migrationBackups` | `Record<string, { d1: string; r2: string }>` | Conditional | A D1 and R2 recovery reference for every target moving to a different or previously unknown EmDash migration identity. References are opaque operator evidence, not credentials. |

Example migration-aware canary:

```bash
curl -X POST "$PROVISIONER_URL/api/fleet/upgrade" \
  -H "Authorization: Bearer $PROVISIONER_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "publicationIds": ["01JABCDEF"],
    "version": "emdash-1.7.0-hotmetal.8650f6a76456",
    "migrationBackups": {
      "01JABCDEF": {
        "d1": "time-travel:2026-09-29T09:30:00Z",
        "r2": "copy:r2://operations/hotmetal/01JABCDEF/pre-emdash-1.7.0-hotmetal.8650f6a76456"
      }
    }
  }'
```

Successful response:

```json
{
  "version": "emdash-1.7.0-hotmetal.8650f6a76456",
  "targeted": 1,
  "upgraded": [
    {
      "publicationId": "01JABCDEF",
      "scriptName": "pub-01jabcdef",
      "bootStatus": 200,
      "emdashVersion": "1.0.1"
    }
  ],
  "failed": [],
  "skipped": []
}
```

`failed[]` entries contain `publicationId`, a `stage` of `metadata`, `upload`, or
`migration-health`, and a safe error message. `skipped[]` entries identify requested
publications that were absent, used another CMS, or were not ready.

Status codes:

- `200` — every targeted tenant upgraded, or there were no eligible tenants.
- `207` — some targeted tenants upgraded and some failed.
- `502` — every targeted tenant failed.
- `400` — invalid JSON/selector/version, missing release or migration manifest, or
  missing backup references for one or more migration targets.
- `401` — invalid bearer token.

If `migration-health` fails, the new Worker may already be live even though its
metadata was not advanced. Stop the batch. Roll back with the previous immutable
bundle plus the matching pre-migration D1 recovery point (and R2 snapshot if needed).
Do not edit EmDash migration rows or improvise a down migration. The full release and
recovery procedure is in `docs/emdash-phase3-runbook.md`.

## Local development

```bash
pnpm dev:stack                       # web + DAL + scout + publisher in one miniflare session
npx tsx scripts/test-agents-api.ts   # creates a temp API key, exercises every endpoint, cleans up
```

The test script points at `http://localhost:5174/agents-api/v1` by default;
override with `API_URL`. Set `CLOUDFLARE_ACCOUNT_ID` before `dev:stack` if your
Wrangler login can see more than one account, or it exits on startup.

**Run the posts endpoints against a real EmDash instance**, not just SonicJS —
the two CMSs behave differently enough that only one of them exercises the
revision model:

1. Start an EmDash instance and mint a PAT (see `docs/emdash-integration-guide.md`).
2. Seed a publication in the local D1 and point it at that instance:
   `PUB_SLUG=<slug> PAT=ec_pat_... BASE_URL=http://localhost:4321 pnpm tsx scripts/flag-emdash-publication.ts`
3. Run the suite above. The posts tests use the caller's first publication.

`scripts/emdash-update-path-test.ts` checks the same ground one layer lower,
straight against an instance with no dev stack — worth running after any change
to `EmdashCmsClient`.


## Clerk webhook receiver

`POST https://hotmetalapp.com/webhooks/clerk` is separate from the Agents API.
It uses Svix signatures rather than Clerk JWT or `hm_` authentication. The Web
Postman collection includes a request template.

Required headers: `Content-Type: application/json`, `svix-id` (message ID),
`svix-timestamp` (Unix seconds), and `svix-signature` (signature of the exact raw
request body). Sign with the existing Clerk webhook signing secret; do not
reserialize the body after signing.

```json
{
  "type": "waitlistEntry.created",
  "data": { "email_address": "writer@example.com" }
}
```

`type` must be a string and `data` an object. The handled waitlist event accepts
optional `data.email_address` or `data.emailAddress`. Events other than
`waitlistEntry.created` and `user.created` are acknowledged without processing. Svix 2 verifies the raw payload
and returns no parsed value; the handler parses and validates JSON only after
verification.

Responses: `200 {"received":true}`; missing signature headers return
`400 {"error":"Missing svix headers"}`; invalid signatures or malformed event
bodies return `400 {"error":"Invalid signature"}`; missing server configuration
returns `500 {"error":"Webhook not configured"}`. Notification delivery failure
is logged and acknowledged with 200 to preserve the existing retry contract.

For FAR-68, subscribe the same Clerk endpoint to `user.created`. A signed
event with an opaque `data.id` and millisecond `data.created_at` produces one
`hot_metal/sign_up` event with that ID and an ISO timestamp. No profile fields or
untrusted metadata are forwarded. Configure `VISION_WEBHOOK_URL` (approved HTTPS
destination only) and `VISION_WEBHOOK_SECRET` in the Worker environment.
A `503` on downstream failure asks Clerk to retry independently of account
creation. Successful delivery is stored durably by user ID. For an ambiguous
delivery (receiver accepted the request but the response was lost), the
receiver must deduplicate by `(product,event,id)` or the stable
`Idempotency-Key` header. Confirm this before enabling the Clerk subscription.
No backfill is performed.

## Generation durability and idempotency

`POST /publications/{id}/drafts/generate` accepts JSON `title` and `instructions` (required), optional `styleId`, `autoPublish` (default false), `webhookUrl`, and `idempotencyKey`. Without a webhook it remains synchronous and returns `{data:{sessionId,draft,status}}`. With a validated public HTTPS webhook it durably submits to `GenerationWorkflow` and preserves HTTP202 `{data:{sessionId,status:"generating"}}`. The session ID also identifies the persisted job. The existing `GET /sessions/{id}` and `GET /sessions/{id}/drafts/{version}` retrieve results; no new public REST job-status path is added.

Supply a stable `idempotencyKey` (1–200 characters) when retrying asynchronous submissions. Same key and input recovers the original handle; different input with that key returns409 `CONFLICT`. If omitted, the REST adapter generates a fresh key; retrying without a key can create a new request. Synchronous generation does not use the durable reservation/idempotency mechanism. Callback delivery retries separately from generation and publishing.

```bash
curl -X POST "https://hotmetalapp.com/agents-api/v1/publications/$PUB_ID/drafts/generate" \
  -H "Authorization: Bearer $HM_API_KEY" -H 'Content-Type: application/json' \
  -d '{"title":"Shipping on Cloudflare","instructions":"Explain the architecture with sources.","autoPublish":false,"webhookUrl":"https://example.org/hooks/drafts","idempotencyKey":"cloudflare-draft-1"}'
```

Interrupted generation is observable as a failed job; ambiguous publication becomes `publish_unknown` and is never automatically repeated. Inspect saved drafts and the actual CMS before submitting new publication work. Blog success/social failure remains a partial outcome. Shared writer errors retain validation400, missingdraft404, oversizedbody413 and busy 429 semantics. Invalid draft-version path values are rejected rather than partially parsed. For states and recovery see [MCP generation](mcp.md#durable-generation-and-recovery).

## Webhook signing secret (`GET /api/webhook-secret`, `POST /api/webhook-secret/rotate`)

Every generation webhook (`draft.ready`, `draft.published`, `draft.failed`) carries
`X-HotMetal-Signature`: the HMAC-SHA256 of the raw JSON body, lowercase hex, keyed
with the **account's** webhook signing secret. The secret belongs to the user who
made the request (the job's `userId`), not to the API key, so one secret covers
every key. Users see and rotate it in Settings > API keys. Verification steps for
receivers are in the public docs (`apps/docs` → `api/overview#webhook-security`).

Storage: `users.webhook_secret` (migration `0028`), AES-GCM encrypted with the
data layer's `TOKEN_ENCRYPTION_KEY` (`services/data-layer/src/crypto.ts`). It is
`NULL` until first needed and is made on the first `GET` or the first webhook,
whichever comes first. `getUserById` never returns it. Delivery
(`apps/web/src/infrastructure/generation-dependencies.ts`) reads it through
`DAL.getOrCreateWebhookSecret(userId)` each time the durable callback step runs, so a
rotation applies to later workflow retries. `deliverWebhook`'s own quick retries
(3 attempts, ~34 s) reuse the signature they started with. If the user no longer exists the delivery throws and is not sent.

Both routes are dashboard routes under Clerk auth (`/api/*`); an API key cannot
read or rotate the secret. Responses carry `Cache-Control: no-store`.

### `GET /api/webhook-secret`

Returns the secret, making it first if the account has none.

```bash
curl https://hotmetalapp.com/api/webhook-secret -H "Authorization: Bearer $CLERK_SESSION_JWT"
```

```json
{ "secret": "whsec_3f9c0a…64 hex characters" }
```

### `POST /api/webhook-secret/rotate`

Replaces the secret and returns the new one. No body. Webhooks sent afterwards are
signed with the new secret only; a delivery already mid-send may arrive up to two more
times with the old signature.

```bash
curl -X POST https://hotmetalapp.com/api/webhook-secret/rotate -H "Authorization: Bearer $CLERK_SESSION_JWT"
```

```json
{ "secret": "whsec_81d2e7…64 hex characters" }
```

Errors: `401` without a valid session; `404 {"error":"User not found"}` if the
account row is missing.

## Assistant connection management (Clerk)

These routes are separate from API-key `/agents-api/v1`. Full method/path, headers, fields, examples and errors are documented in [MCP HTTP endpoints](mcp.md#http-endpoints): consent GET/POST `/api/mcp/consent/{id}`, list `/api/mcp/connections`, PATCH/DELETE `/api/mcp/connections/{id}`, and service-only POST `/internal/scout/authorize`. Mutations require same-origin `Origin`; narrowing requires `expectedPolicyVersion` and never expands access. OAuth discovery/authorize/register/token and Streamable HTTP `/mcp` are described there too.

## Conversational writing (MCP and dashboard HTTP)

For collaborative articles, use Hot Metal's own AI writer through MCP: create a session, exchange messages, poll replies, then list/read the drafts it saves. This is the primary assistant workflow; one-shot `/drafts/generate` remains available for publication-assigned generation. The new conversation extension's hosted model/consumer verification is tracked separately from the earlier MCP startup release.

MCP adds four tools over the existing `/mcp` endpoint, with OAuth authentication:

| Tool | Input | Output |
|---|---|---|
| `createWritingSession` | Optional `title`, `publicationId`, `seedContext`, `styleId` | `{sessionId,title,status,publicationId,currentDraftVersion,createdAt,updatedAt}` |
| `sendWriterMessage` | Required `sessionId`, `message` (1–100,000 characters), `idempotencyKey` (1–200) | `{turnId,sessionId,status,error,createdAt,updatedAt}` |
| `getWriterConversation` | `sessionId`; optional `turnId`, returned `cursor`, `limit` 1–100 (default 50) | `{sessionId,messages:[{id,role,text,truncated?}],turns:[receipt],nextCursor}` |
| `listDrafts` | `sessionId` | `{data:[{version,title,wordCount,isFinal,createdAt}]}` |

Use `createWritingSession({"title":"Architecture article"})` without a publication, or add an actual allowed `publicationId`. Send a question/outline request with a stable turn key. Poll the receipt using `getWriterConversation`, then send a distinct drafting/revision message with a new key in the same session. `turnId` filters receipts; message pagination is independent. A completed reply may ask a clarifying question without saving a draft. Read `listDrafts` and `getDraftVersion` to inspect what Hot Metal's writer actually saved. Direct `updateDraft` remains available for explicitly requested manual edits; it is not the default substitute for writer collaboration.

Turns are `queued`, `running`, `completed`, `failed`, `cancelled` or `interrupted`. Durability is provided by the session's installed Agents queue and persisted history/receipts, with no new Workflow. Reuse the same session/key/message when a submission response is lost; mismatched input conflicts. Failed/interrupted turns require checking conversation/drafts before a new turn, and interrupted turns never automatically replay.

An unassigned session created through MCP is private to its origin connection and visible to its owner in the UI. Other MCP connections, including a replacement connection, cannot inherit it; unrelated private sessions remain inaccessible. Assigned sessions use live publication grants. Unassigned styles are prebuilt only; assigned sessions may also use the publication's configured custom style. Raw publishing is excluded from delegated writer turns. Explicit `publishDraft` can choose an authorized `publicationId` for an origin-owned unassigned session; an assigned session cannot rehome. Publishing/outlets retain separate consent checks.

The dashboard HTTP routes retain their existing contracts and now call shared BL/the same writer engine:

- `POST /api/sessions`: Clerk Bearer token, JSON object with optional `title` (up to 500), `publicationId`, `ideaId`, `seedContext` (up to 100,000), `styleId`; returns 201 with the unwrapped session. Identity comes from Clerk, never body `userId`. Empty `{}` creates an unassigned session. Internal MCP origin metadata is excluded.
- `POST /api/sessions/{id}/chat`: Clerk Bearer token, JSON `{"message":"Suggest an outline before drafting."}`; returns 200 `{text,finishReason,usage}` (model metadata when available), through the same persisted writer engine.

Both require `Content-Type: application/json`; missing/invalid credentials return 401, invalid input 400, inaccessible session/publication/style 404, writer busy 429, and upstream/model failures use the established safe errors. No new API-key REST conversation/history endpoint is added. Full MCP schemas and HTTP examples are in [the companion OpenAPI](mcp-openapi.json), [MCP Postman](../postman/Hot_Metal_MCP.postman_collection.json) and [Web Postman](../postman/Hot_Metal_Web.postman_collection.json).

### Dashboard publication deletion

`DELETE /api/publications/{id}` requires `Authorization: Bearer <Clerk JWT>`.
`id` is the owned publication UUID. There are no query parameters or request body.
Send `Accept: application/json`. Success is `200 {"deleted":true}`; a missing or
inaccessible publication returns `404 {"error":"Publication not found"}`. Missing
or invalid authentication returns 401. EmDash teardown failure returns
`502 {"error":"Failed to tear down the EmDash instance. Publication not deleted — please try again."}`.
Other internal failures return `500 {"error":"Internal server error"}`.

Deletion cascades to topics and ideas. Writing sessions and their drafts remain;
their publication/idea links are cleared as needed in the same database batch.
A database failure rolls back those link changes. The dashboard displays failures
inside its confirmation dialog and allows retry. EmDash infrastructure teardown
precedes the database batch and cannot be rolled back by it.

A connected custom domain is unregistered from Cloudflare before the database
batch, so the same domain can later be connected to another publication. A
Cloudflare failure there does not block the delete; it is logged
(`Failed to remove custom hostname of deleted publication`, with `cfHostnameId`)
for manual cleanup.


## Dashboard bulk idea management

`POST /api/ideas/bulk` is a dashboard endpoint authenticated with the Clerk JWT
in `Authorization: Bearer <token>`. It is not exposed through the API-key REST
or MCP tool surfaces. Send `Content-Type: application/json`; no URL or query
parameters are used.

JSON body fields:

| Field | Required | Type | Meaning |
|---|---|---|---|
| `action` | Yes | `"dismiss"` or `"delete"` | Dismiss New/Reviewed ideas, or permanently delete all statuses. |
| `publicationId` | No | Nonempty string | Restrict to one owned publication. Omit to target all owned publications. `null` and empty strings are invalid. |

The server derives the user from authentication and checks the entire scope
before mutating it. The action affects all matching database rows, not just
cards currently rendered. Delete clears session idea references atomically,
preserving writing sessions, drafts, and publication links. Dismiss leaves
Promoted and Dismissed ideas unchanged. No matching ideas returns `affected: 0`.

```sh
curl -X POST 'https://hotmetalapp.com/api/ideas/bulk' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"action":"dismiss","publicationId":"pub_123"}'

# Delete every idea across all owned publications:
curl -X POST 'https://hotmetalapp.com/api/ideas/bulk' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"action":"delete"}'
```

Success: HTTP 200 `{"affected":12}` where `affected` is the number of idea rows
changed or deleted. Errors use `{ "error": "message" }`:

- 400 for invalid JSON, a non-object body, an invalid action or publication ID.
- 401 for missing or invalid authentication.
- 403 when the authenticated account is unavailable or not authorized.
- 404 `{"error":"Publication not found"}` for a missing or foreign publication.
- 500 `{"error":"Internal server error"}` for an unexpected failure; an atomic
  database failure leaves ideas and session references unchanged.

The request is safe to repeat against an unchanged scope: it affects zero rows
once everything has been dismissed/deleted. Ideas created between attempts are
new matching rows and will be affected. The dashboard asks for confirmation for
both actions and does not automatically retry. Deploy the data-layer Worker
before the web Worker; no schema migration is required.

## Dashboard current user (`GET` / `PATCH /api/me`)

`GET /api/me` returns the signed-in dashboard user. It is authenticated with the
Clerk JWT in `Authorization: Bearer <token>` and takes no parameters or body.
(The API-key surface has its own `GET /agents-api/v1/me`.)

```sh
curl 'https://hotmetalapp.com/api/me' -H 'Authorization: Bearer <clerk-jwt>'
```

Success: HTTP 200

```json
{
  "id": "user_2abcDEF",
  "email": "ada@example.com",
  "name": "Ada Lovelace",
  "tier": "creator",
  "defaultStyleId": "style_9f2c",
  "talk": false
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Clerk user ID. |
| `email`, `name` | string | From the current Clerk session claims. |
| `tier` | string | The account's plan tier. |
| `defaultStyleId` | string or null | The account's default voice (a writing style ID), or `null`. |
| `talk` | boolean | Whether this user may use Talk, the live voice conversation (see [Talk](#talk-live-voice-with-the-writing-partner-prototype)). `true` only when `OPENAI_API_KEY` is set and `TALK_ALLOWLIST` is `*` or lists the user's ID or email. |

Errors use `{ "error": "message" }`: 401 for a missing or invalid token, 403
when the account is unavailable.

### `PATCH /api/me` — change the default voice

The only account setting changed here is `defaultStyleId`: the voice used when
neither the story nor its blog has one (story voice, then blog voice, then this).
It must be a built-in style or one of the caller's own (`GET /api/styles`);
`null` clears it. Deleting the style clears it too.

```sh
curl -X PATCH 'https://hotmetalapp.com/api/me' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"defaultStyleId":"style_9f2c"}'
```

Success: HTTP 200 with the same body as `GET /api/me`. Errors: 400 for a
non-object body, any other field, a non-string value or an unknown style; 403
for a non-dashboard caller. `defaultStyleId` is not part of the Agents API
`GET /agents-api/v1/me`.

## Email preferences (`GET` / `PATCH /api/notifications/preferences`)

Which emails Hot Metal sends the signed-in dashboard user. Both calls use the
Clerk JWT in `Authorization: Bearer <token>`. The first `GET` creates the
preferences with every email on.

| Field | Type | The email |
|---|---|---|
| `newIdeas` | boolean | Autopilot found new ideas for one of the user's blogs. |
| `draftReady` | boolean | Autopilot wrote a draft that is waiting for review. |
| `postPublished` | boolean | Autopilot published a post on its own. |
| `newComment` | boolean | A reader commented on one of the user's posts. |

```sh
curl 'https://hotmetalapp.com/api/notifications/preferences' -H 'Authorization: Bearer <clerk-jwt>'
```

Success: HTTP 200

```json
{ "newIdeas": true, "draftReady": true, "postPublished": false, "newComment": true }
```

`PATCH` changes only the fields it is sent (at least one) and returns all four:

```sh
curl -X PATCH 'https://hotmetalapp.com/api/notifications/preferences' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"newComment":false}'
```

Success: HTTP 200 with the same body as `GET`. Errors: 400 when the body is not
a JSON object, a field is not a boolean, or no field is sent; 401 for a missing
or invalid token. Unknown fields are ignored. (Until 2026-12-05 the `PATCH`
ignored `newComment`, so a request carrying only that field was refused with
400.)

## Dashboard v2 endpoints

Added for the new dashboard (see [dashboard-v2.md](dashboard-v2.md)); classic
can use them too. All are Clerk-authenticated (`Authorization: Bearer
<clerk-jwt>`), take JSON, and return errors as `{ "error": "message" }`. Times
are Unix seconds.

### Move a story: `PATCH /api/sessions/:id`

Besides `title` and `status`, the body may carry:

| Field | Type | Meaning |
|---|---|---|
| `publicationId` | string or null | Move the story to another blog you own, or to no blog (`null`). Sending its current blog is a no-op. |
| `readyAt` | `null` only | Clear "ready for review" (the writer has looked at it). Setting a time is refused. |

```sh
curl -X PATCH 'https://hotmetalapp.com/api/sessions/ses_123' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"publicationId":"pub_456","readyAt":null}'
```

Success: HTTP 200 with the session. Sessions now include `readyAt` (number or
`null`): set when a draft is written for the writer (Autopilot or the Agents
API `drafts/generate`), cleared when it is published, when the writer chats in
the story, or by this PATCH. Errors: 400 for a malformed `publicationId` or a
non-null `readyAt`; 404 for an unknown session or a blog you don't own; 409
`A published story cannot move to another blog`, or while an Agents API
generation job is still writing it (`queued`/`running`). A move takes effect on
the writer's next turn (its voice falls back to the new blog's). Clearing an
already-clear `readyAt` writes nothing. Clearing it on its own does not change
`updatedAt` (reading a draft is not editing it).

The first publish from the writer chat (the agent's publish tool) now also
marks the session `completed` with its `cmsPostId`, like
`POST /api/sessions/:id/publish`, so it appears with published stories and
counts toward the weekly quota in the week of that first publish. The chat
publishes a story only once: for a story that already has a post, even one
revised since, the tool refuses and the writer updates the live post with
"Update post" (`POST /api/sessions/:id/publish`, which updates it in place).

### Ideas across all blogs: `GET /api/ideas?status=`

Returns `{ "data": Idea[] }`, newest first, from every blog you own. `status`
is optional: `new`, `reviewed`, `promoted` or `dismissed` (400 otherwise).

```sh
curl 'https://hotmetalapp.com/api/ideas?status=new' -H 'Authorization: Bearer <clerk-jwt>'
```

### Blog address check: `GET /api/publications/slug-available?slug=`

A blog lives at `<slug>.hotmetalapp.com`, and slugs are unique across all
accounts. This says whether one is free, without revealing whose blog has it:

```json
{ "slug": "field-notes", "available": true }
{ "slug": "www", "available": false, "reason": "reserved" }
```

`reason` is `invalid` (not lowercase words joined by single dashes, or longer
than 63 characters), `reserved` (a Hot Metal subdomain such as `www`, `cms`,
`images`) or `taken`. 400 when `slug` is missing. Creating or renaming a blog
onto an unavailable address returns 409 (`invalid` stays a 400). The check is
advisory: a unique index on `publications.slug` is the final guard.

### Template and tagline on create / update

`POST /api/publications` now stores `templateId` (one of the template IDs,
default `starter`) and `tagline`. `PATCH /api/publications/:id` accepts
`tagline`. `tagline` is a string of at most 160 characters; it is trimmed, and
empty or `null` clears it.

### The writing partner's images (`writerImagesEnabled`)

`PATCH /api/publications/:id` accepts `writerImagesEnabled` (boolean, default
`true` for every blog). When it is on, the writing partner may make images
(diagrams, charts, pictures) and put them into the blog's stories, in the chat
and in Autopilot. Each one counts toward the writer's daily images. Publication
responses include it (except to MCP callers, whose view lists fewer fields).
Stories with no blog always allow it.

```sh
curl -X PATCH 'https://hotmetalapp.com/api/publications/pub_123' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"writerImagesEnabled":false}'
```

Returns the updated publication, with `"writerImagesEnabled": false`. 400 when
it isn't a boolean.

### Published stories (G7)

No new endpoint: `GET /api/sessions?status=completed` lists stories published
from Hot Metal (`cmsPostId` set). Posts written elsewhere stay on
`GET /api/publications/:id/posts`.

Deploy order: apply migration `0025` first (`pnpm dal:migrate:remote`), then
deploy data-layer, then web. The code expects the new columns (for example,
deleting a writing style also clears `users.default_style_id`), so do not
deploy before migrating. content-scout is unchanged.

### Story images

A story's images: its featured (cover) image, made with ByteDance Seedream 5.0
Pro on fal.ai or uploaded, and images inside the article, made with Google Nano
Banana 3 on fal.ai or uploaded. All four routes are Clerk-authenticated, scoped
to a session you own (404 otherwise), and used by the dashboard.

**`POST /api/sessions/:id/generate-image-prompt`** suggests a description
from the latest draft. With no body it describes a cover image. With a JSON
body it describes an image for a point in the article:

| Field | Type | Meaning |
|---|---|---|
| `before` | string, optional | The draft's text before the insertion point. Only the last 4000 characters are read. |
| `after` | string, optional | The draft's text after it. Only the first 4000 characters are read. |

```sh
curl -X POST 'https://hotmetalapp.com/api/sessions/ses_123/generate-image-prompt' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"before":"Every post goes through three stages.","after":"Each stage hands off to the next."}'
```

Returns `{ "prompt": "A clean left-to-right flow diagram with three boxes…" }`.
400 when the story has no draft yet; 500 when the draft couldn’t be read;
502 when no prompt could be written.

**`POST /api/sessions/:id/generate-images`** makes image options from a
description and copies them to Hot Metal's image storage.

| Field | Type | Meaning |
|---|---|---|
| `prompt` | string, 1–1000 characters | What the image should show. |
| `aspect` | `"16:9"`, `"4:3"`, `"1:1"` or `"4:5"`, optional | Set it for an image inside the article. Leave it out for cover image options. |

Without `aspect`: four Seedream cover options (JPEG), in the shape the
story's blog shows its image (for example 2560×800 for One Signal's 16:5
strip, or 1280×1280 for square templates and stories with no blog), stored at
`sessions/{id}/…`. With `aspect`: two Nano Banana options (1K WebP, for
example 1344×756 at 16:9), stored at `sessions/{id}/inline/…`, plus `alt`:
alt text written from the description.

```sh
curl -X POST 'https://hotmetalapp.com/api/sessions/ses_123/generate-images' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"A clean flow diagram: Idea → Draft → Published, one box each, labelled","aspect":"16:9"}'
```

Success (200), as soon as the slowest image is ready (each is its own fal
call; fal is given up to 180 seconds for each):

```json
{
  "images": [
    { "id": "0b6c…", "url": "https://images.hotmetalapp.com/sessions/ses_123/inline/0b6c….webp" },
    { "id": "5e1a…", "url": "https://images.hotmetalapp.com/sessions/ses_123/inline/5e1a….webp" }
  ],
  "alt": "A flow diagram of a story moving from idea to draft to published"
}
```

Cover options have no `alt`. You may get fewer images than asked: when some
couldn't be made or stored, or when the day has fewer images left than the
request asks for. In local dev (no `IMAGE_BASE_URL`) the URLs are
`{origin}/api/images/sessions/…`.

Errors:

- 400: missing or too-long `prompt`, or an `aspect` that isn't one of the four.
- 422: fal refused the description on safety grounds, or Nano Banana answered
  without an image ("Try describing it differently").
- 429: too many requests in a short while (`Retry-After: 60`), or the day's
  images for your plan are used up. The cap counts images, not requests:
  Creator 40, Growth 120, Enterprise 400 a UTC day, shared with the images
  the writing partner makes. An image fal turned down outright (a 4xx answer)
  is given back; one that timed out or failed after fal may have made it
  still counts.
- 502: fal or storage failed. 503: image generation isn't configured
  (`FAL_API_KEY` unset).

**`POST /api/sessions/:id/select-image`** sets or clears the featured image.

| Field | Type | Meaning |
|---|---|---|
| `imageUrl` | string or `null` | An image URL this app returned for this session (from `generate-images` or `upload-inline-image`), or `null` to remove the image. |

```sh
curl -X POST 'https://hotmetalapp.com/api/sessions/ses_123/select-image' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"imageUrl":"https://images.hotmetalapp.com/sessions/ses_123/0b6c….jpg"}'
```

Returns `{ "featuredImageUrl": "https://images.hotmetalapp.com/sessions/ses_123/0b6c….jpg" }`
(or `null`). The stored URL is rebuilt from the image's storage key, so a query
string, fragment or credentials are dropped. 400 when `imageUrl` isn't a string
or `null`, is blank, or isn't an image of this session that exists in storage.
A live post takes the new image when it is next updated (publishing again);
clearing the image doesn't remove it from a live post.

**`POST /api/sessions/:id/upload-inline-image`** uploads your own image
(multipart form, field `file`; JPEG, PNG, WebP or GIF up to 5 MB). Returns
`{ "url": "https://images.hotmetalapp.com/sessions/ses_123/inline/….png" }`,
usable in the draft (as `![alt](url)`) or with `select-image`.

**Images in a draft** are Markdown images, `![alt](url)`. They publish with the
post: the blog shows them in the body. When the writing partner saves a new
version, `save_draft` refuses one that leaves out an image of the current
version unless the image's URL is listed in its `removedImages`, so the
partner can't drop an image by accident while rewriting.

### Talk: live voice with the writing partner (prototype)

Talk lets the writer talk a story through out loud with the writing partner:
before the first draft, and after each draft to decide what to change. The browser holds a WebRTC call with OpenAI GPT-Live
(`gpt-live-1.1`); our server creates the call and stays attached to it, so
research the partner asks for runs on our side with the same research tools as
the chat. The call ends when the writer goes back to typing or asks for the
draft (or, once there is one, the changes); the conversation then lands in the
chat, and the chat writes the first draft or a new version. See
[dashboard-v2.md](dashboard-v2.md#talk-live-voice-with-the-writing-partner-prototype).

Both routes are Clerk-authenticated, need write access to the story, and answer
404 `{"error":"Not found"}` when Talk is off for the caller (no
`OPENAI_API_KEY`, or the caller is not in `TALK_ALLOWLIST`) or the story is not
theirs.

**`POST /api/sessions/:id/talk`** starts a call. The body carries the browser's
WebRTC offer (SDP, at most 64 KB). The browser must create a data channel named
`oai-events` before making the offer.

| Field | Type | Meaning |
|---|---|---|
| `sdp` | string | The browser's SDP offer, after ICE gathering. |

```sh
curl -X POST 'https://hotmetalapp.com/api/sessions/ses_123/talk' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"sdp":"v=0\r\no=- 4611731400430051336 2 IN IP4 127.0.0.1\r\n…"}'
```

Success (200): `{ "sdp": "v=0\r\n…", "liveSessionId": "sess_…", "maxSeconds": 600 }`. `sdp` is
OpenAI's SDP answer, for `setRemoteDescription({ type: 'answer', sdp })`;
`liveSessionId` names this call for `talk/end`. `maxSeconds` is the longest
the call may run on the writer's plan (Creator 600, Growth 1800, Enterprise
3600); the server ends it then, and the client sees `session.closed`. Starting a second call on the
same story ends the first. A client that gives up after this succeeds (the
writer cancelled, or the answer can't be applied) should still call `talk/end`,
or the call stays open.

Errors:

- 400: invalid JSON, or `sdp` missing, blank or over 64 KB.
- 404: Talk is off for the caller, or the story is not theirs.
- 409: the writer is busy with a turn.
- 429: the writer has started all the calls their plan allows today
  (`talkCallsPerDay`: Creator 3, Growth 10, Enterprise 30, per UTC day). A
  call that fails to start (any other error) doesn't count.
- 502: OpenAI refused the call or our server could not attach to it.
- 503: `OPENAI_API_KEY` is not set on the server.

**`POST /api/sessions/:id/talk/end`** ends the story's call politely: the
partner finishes its sentence, then the call closes.

| Field | Type | Meaning |
|---|---|---|
| `liveSessionId` | string | The call to end, from the start response. If the story's current call is a different one (another tab started it), nothing is ended. |
| `write` | boolean, optional | `true`: after the call, start writing the first draft in the chat. Anything else: just go back to typing, even if the partner had started handing over to the draft. |

```sh
curl -X POST 'https://hotmetalapp.com/api/sessions/ses_123/talk/end' \
  -H 'Authorization: Bearer <clerk-jwt>' \
  -H 'Content-Type: application/json' \
  -d '{"liveSessionId":"sess_abc123","write":true}'
```

Returns `{ "ended": true }`, or `{ "ended": false }` when the server no longer
has that call (the browser then closes it itself over the data channel; with
`write: true` no draft is started). Safe to repeat. 400 when `liveSessionId`
is missing. After the call closes, the spoken conversation and
any research notes are added to the chat; with `write: true` the chat then
starts writing the draft.

**Research activity on the agent WebSocket.** While a call's partner looks
something up, the story's writer agent sends this message to the story's agent
WebSocket (`/agents/writer-agent/:sessionId`, the connection the text chat
uses) every time a research step starts or ends:

```json
{
  "type": "talk-activity",
  "liveSessionId": "sess_abc123",
  "busy": true,
  "steps": [
    { "id": "toolu_01", "tool": "search_web", "detail": "remote work productivity 2026", "state": "done" },
    { "id": "toolu_02", "tool": "crawl_url", "detail": "gallup.com", "state": "running" }
  ],
  "sources": [{ "url": "https://www.gallup.com/workplace/remote", "title": "Remote work" }]
}
```

Each message is a full snapshot: `steps` are the current lookup's (or the last
one's), with `tool` one of `search_web`, `search_news`, `crawl_url`,
`ask_question`, `research_topic`; `state` is `running`, `done` or `failed`;
`detail` is the query, the page's host or the question (at most 80
characters), or `null`. A step that came back empty-handed (the tool answered
`success: false`) is `failed`. `sources` are the 12 most recent pages found in
the call, oldest first. `busy` is `false` once the lookup has finished. Ignore messages whose
`liveSessionId` isn't your call.

Configuration on the `hotmetal-web` Worker: the secret `OPENAI_API_KEY` (an
OpenAI key with GPT-Live access) and the var `TALK_ALLOWLIST` in
`apps/web/wrangler.jsonc` (`*` for everyone, or comma-separated Clerk user IDs
and emails). Talk is off unless both are set, so emptying the var (and
deploying) or deleting the secret is the kill switch.

## Cold Email Council (public, no account)

Base URL `https://coldemails.hotmetalapp.com`, locally `http://localhost:5190`. It is a separate app with its own API: no Clerk token and no `hm_` key. A browser is recognised by the `council_desk` cookie that the first `POST` sets, so keep cookies between calls. Errors are `{ "error": "message", "code": "code" }`, and a mutation with another site's `Origin` is refused (403 `other_site`). How it works: [cold-email-council.md](cold-email-council.md). Postman: `postman/Hot_Metal_Cold_Emails.postman_collection.json`.

| Method and path | What |
| --- | --- |
| `GET /api/reviewers` | The six reviewers with their rules and sources |
| `GET /api/skills/:id` | One rulebook in full; `council` for the Council's |
| `POST /api/sessions` | Start a session. 202 `{ "token" }` |
| `GET /api/sessions/:token` | Its state. Anyone with the token can read it |
| `DELETE /api/sessions/:token` | Delete it. 204, only from the browser that made it |
| `GET /api/me` | This browser's sessions, saved profiles and `contactEmail` (or `null`) |
| `POST /api/profiles` | Save a sender or recipient. 201; the same label replaces it |
| `DELETE /api/profiles/:id` | 204 |
| `POST /api/owner` | `{ "key" }`: lifts the limits for this browser. 204 |

### Start a session: `POST /api/sessions`

```bash
curl -c jar -b jar https://coldemails.hotmetalapp.com/api/sessions -H 'Content-Type: application/json' -d '{
  "mode": "rewrite",
  "reviewers": ["braun", "holland", "lopuch"],
  "council": true,
  "contactEmail": "sam@example.com",
  "brief": { "email": { "subject": "Returns", "body": "Hi Dana, ..." } }
}'
```

| Field | |
| --- | --- |
| `mode` | `review`, `rewrite` or `write` |
| `reviewers` | 1 to 12 of `braun`, `holland`, `lopuch`, `ogilvy`, `halbert`, `schwartz` |
| `council` | Whether the Council reads the reviews. Default `true` |
| `contactEmail` | Where the link to the result goes. Required the first time from a browser; sending another one changes it |
| `parent` | Token of your earlier session that this is a new version of, for before and after |
| `brief.email` | `subject` (300), `body` (6,000). The body is required except in `write` |
| `brief.sender` | `name`, `company`, `website`, `description`, `offer`, `differentiators`, `credentials`, `proof`, `story` |
| `brief.recipient` | `name`, `role`, `company`, `website`, `description`, `challenges`, `observations`, `research`, `relationship` |
| `brief.preferences` | `objective`, `cta`, `tone`, `language`, `length`, `touch` (`""`, `first`, `follow_up`, `reply`), `instructions`, `wantVariant` (an A/B version) |

Everything in `brief` is optional, except that `write` needs `preferences.instructions`, `sender.offer` or `sender.description`. Most text fields take 1,500 characters; `offer`, `proof`, `story`, `observations`, `research` and `instructions` take 4,000; the whole brief 20,000. The same request again within ten minutes returns the same token.

Errors: 400 `email_missing`, `brief_missing`, `contact_missing`, `unknown_reviewer`, `invalid`; 413 `too_long`; 429 `limit_visitor`, `limit_email`; 503 `limit_everyone`.

### Read it: `GET /api/sessions/:token`

Poll every second or two until `status` is `done` or `failed`. Each of `reviews`, and `council`, has its own `status` (`waiting`, `working`, `done`, `failed`), `progress` while it works and `result` when it is done. A failed reviewer doesn't fail the session. Each finding and priority change has an `action`: `replace` (`excerpt` by `replacement`), `cut`, or `ask` (only the sender has the missing fact). `score` is 0 to 100 against the rulebooks, or `null` when nothing could be scored. `usage` is filled in for the owner only. Every field is typed in `apps/cold-emails/shared/contract.ts`.
