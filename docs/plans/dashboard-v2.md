# Dashboard v2 ("Calm") — build plan

Date: 2026-12-04. Status: proposed, not started.

Design source: `design-prototypes/dashboard-ux-2026-12-04/04-calm/` (static
prototype plus README). This plan builds that design inside the real dashboard
(`apps/web`), next to the current one, and switches over when it is ready.

## Outcome

- Signed-in writers can use the new dashboard at `/v2` while the current one
  keeps working unchanged at its current URLs.
- Both dashboards use the same accounts, data and API. Anything written in one
  shows up in the other.
- On switch day the new dashboard moves to the main URLs, old URLs redirect to
  their new equivalents, and the old pages are deleted after a short grace
  period.
- Before the v2 work starts, every dependency is updated (Phase 0), except for
  the deliberate exceptions listed there.

## How to run two dashboards side by side

### Recommended: a `/v2` route tree inside `apps/web`

The new screens live in the same React app and Worker, under their own route
tree:

- **One app, one API, one sign-in.** Clerk, the Hono API, the WriterAgent
  Durable Object and the MCP routes are shared. Nothing is duplicated, and both
  dashboards always show the same data.
- **Its own code folder.** New code goes in `apps/web/src/v2/` (pages,
  components, styles). It may import existing hooks and API functions
  (`lib/api.ts`, `hooks/useWriterChat.ts`), but classic code never imports from
  `v2/`. That one-way rule makes it easy to delete the classic pages later.
- **Loaded only when used.** The whole `/v2` tree is one lazy-loaded chunk
  (`React.lazy`), so classic users download nothing extra.
- **Styles that cannot leak.** Calm uses different fonts (Geist, Literata,
  Bricolage Grotesque) and colours from the current amber/Inter dashboard. All
  v2 styles hang off one `.v2` root class and its CSS variables. Once a lazy
  chunk's CSS loads, it stays loaded even after you navigate back to classic,
  so unscoped v2 styles would restyle the classic pages.
- **One-line switch.** Every v2 link is built from one base path
  (`V2_BASE = '/v2'`) through a small `v2Path()` helper, and every route is
  defined relative to it. On switch day the base becomes `''`, so no link has to
  be edited by hand.
- **Allow-list only until switch day** (decided 2026-12-04). `/v2` is open
  only to allow-listed accounts; everyone else is sent to classic. There is no
  public opt-in: users see the new dashboard for the first time when it
  replaces the old one. Allow-listed accounts get "Try the new dashboard" in
  the classic sidebar and "Back to classic" in v2.

No Worker or asset configuration changes are needed. `/v2/*` is not in
`run_worker_first`, so it falls through to the SPA's `index.html` like every
other dashboard route.

### Alternatives considered

- **A separate app on its own subdomain** (e.g. `v2.hotmetalapp.com`): rejected.
  It would need a second Clerk origin, either CORS or a duplicated API, and a
  second deploy, all to show the same data.
- **A feature flag on the same URLs** (one URL, flag picks the UI): rejected for
  now. You can't open both versions side by side to compare, and every page has
  to stay compatible with two UIs at once. It is a fine way to run the final
  rollout, but `/v2` is simpler while v2 is incomplete.

### New URL map

| v2 URL | Screen | Replaces (classic) |
| --- | --- | --- |
| `/v2` | Home (composer, waiting, ideas, your blogs) | `/dashboard` |
| `/v2/stories` | One list: ideas, drafting, ready, published | `/writing`, `/ideas`, `/publications/:id/posts` |
| `/v2/stories/:sessionId` | Writing room | `/writing/:id` |
| `/v2/blogs` | All blogs | `/publications` |
| `/v2/blogs/:id` | One blog: preview, look, rows | `/publications/:id` |
| `/v2/blogs/:id/autopilot` | Autopilot for that blog | Autopilot part of `/publications/:id/settings` |
| `/v2/blogs/:id/settings` | Address, feeds, comments, delete | Rest of `/publications/:id/settings` |
| `/v2/blogs/:id/comments` | Comment moderation | `/publications/:id/comments` |
| `/v2/voice` | Voice | `/styles` |
| `/v2/settings` | Plan and billing, connections, MCP, API keys | `/settings` |

The prototype's "scope" (All blogs vs one blog) is remembered per user in
`localStorage`, and the `/v2/blogs/:id/*` URLs set it, so a shared link always
opens in the right blog.

## What the backend already supports, and the gaps

Checked against the code on 2026-12-04 (`apps/web/src/api/*`, `bl/content.ts`,
`bl/generation.ts`, `services/data-layer`). Most of the new UI is a new face on
existing endpoints. The gaps are small, additive API changes that are safe for
classic too.

**Works as is**
- Creating a story with or without a blog: `POST /api/sessions`
  (`publicationId` is optional).
- Listing every session across blogs: `GET /api/sessions`.
- Publishing to any blog you own: `POST /api/sessions/:id/publish`. It
  already moves the session to the target blog.
- Promoting and dismissing ideas: `POST /api/ideas/:id/promote`,
  `PATCH /api/ideas/:id`.
- Topics; Autopilot on/off (`scout_enabled`), schedule and mode
  (`auto_publish_mode`: `ideas-only` / `draft` / `full-auto`, which map to the
  prototype's suggest / draft / publish).
- Changing a blog's template: `PATCH /api/publications/:id { templateId }`.
- Creating a blog with EmDash provisioning, then polling
  `GET /api/publications/:id` for `cms_provisioning_status`.
- Learning a voice from a URL: `POST /api/styles/analyze-url`, then
  `POST /api/styles`.
- LinkedIn and X posting, plus generated post text.

**Gaps to close (Phase 2)**

| # | Gap | Change |
| --- | --- | --- |
| G1 | You can't move a story to another blog, or to no blog | Let `PATCH /api/sessions/:id` accept `publicationId` (or `null`). Check that the caller owns the target blog; refuse for completed (published) sessions. The DAL already supports it. |
| G2 | There's no "ready for review" state. An Autopilot draft looks the same as a manual one. | Add `sessions.ready_at` (set when Autopilot finishes a draft, cleared when the writer opens or edits it). See the decision below. |
| G3 | No list of ideas across all blogs (classic calls one endpoint per blog) | `GET /api/ideas?status=` across all of the user's blogs. |
| G4 | Create ignores `templateId`; PATCH ignores `tagline` | Accept `templateId` and `tagline` on create, and `tagline` on PATCH. |
| G5 | No address availability check; `publications.slug` is not unique | `GET /api/publications/slug-available?slug=`. Before relying on it, check how the provisioner names tenants and subdomains, and whether a unique index is needed. |
| G6 | No account-wide default voice (only per blog and per session) | `users.default_style_id` plus a GET/PATCH on the current user. |
| G7 | A blog's published posts come from its CMS; nothing lists them across blogs | v2 lists published stories from completed sessions in D1 (`cms_post_id` set). Posts written outside Hot Metal stay on the blog page (existing per-blog endpoint). |

**Deferred (in the prototype, not in the first release)**
- **Scheduled publishing.** Nothing supports it today (no endpoint, no column).
  v2 ships with "Publish now" only.
- **Persistent "Editor pass" before/after.** `proofread_draft` returns its
  findings only in chat; nothing is stored. Leave the pill out until edits are
  stored.
- **Autopilot "Lately" timeline.** There is no table of runs. v2 shows the
  blog's latest Autopilot ideas and drafts from existing ideas and sessions.
- **Schedule shapes.** The prototype offers "Every weekday", "Every Monday" and
  "Twice a week", but the stored shapes are `daily`, `times_per_day` and
  `every_n_days`. v2 only offers choices that map onto those shapes. Adding
  weekday schedules is a later backend change.
- **Copy out as HTML / LinkedIn / X.** Done in the browser from the Markdown
  (`marked`, already a dependency) plus the existing generate-post endpoints.
  No new API.

Per `CLAUDE.md`, each Phase 2 endpoint change also updates `postman/`,
`docs/API_GUIDE.md` and the OpenAPI file used by MCP. New DAL migrations go in
`services/data-layer/migrations/` only.

## Phases

Each phase is its own branch and PR, reviewed, built and type-checked before
merging. Phases 3–7 can overlap once 1 and 2 have landed.

### Phase 0 — Bring every dependency up to date (before any v2 code)

Status (2026-12-04): done except EmDash. Committed as `27b4f5b` on branch
`chore/deps-2026-12` (worktree `~/claude/projects/hotmetal/chore-deps-2026-12`),
not pushed yet. EmDash 1.3.1 → 1.7.0 is still to do, as its own step.

Do it first, as its own PR, so the v2 work starts on a fresh base and no v2
diff mixes with lockfile churn. The last full upgrade was 2026-10-29
(`docs/dependency-upgrades.md`). This worktree has no `node_modules` yet, so
the first step is `pnpm install --frozen-lockfile`, then a fresh
`pnpm -r outdated`.

A first check of npm against the lockfile ranges (2026-12-04) found 81 packages
behind, almost all minor or patch releases. These need care:

- **Pre-1.0 and protocol-sensitive packages**, upgraded on their own and tested
  against the real code paths:
  - `agents` 0.31 → 0.35, which runs WriterAgent and the durable writer-turn
    queue.
  - `@cloudflare/ai-chat` 0.12.2 → 0.12.4.
  - `@cloudflare/workers-oauth-provider` 1.2.4 → 1.4.0 (MCP OAuth). Re-run the
    13 OAuth tests.
  - `@modelcontextprotocol/server` 2.3 → 2.4.
- **Tiptap 3.32 → 3.35.** Bump the root `pnpm.overrides` for core, pm and
  extensions together, so only one core version is installed.
- **Cloudflare tooling:**
  - `wrangler` 4.155 → 4.171.
  - `@cloudflare/vite-plugin` 1.66 → 1.72.
  - `@cloudflare/vitest-plugin` 1.4 → 1.10.
  - `workers-types`; then regenerate `env.d.ts` with `pnpm types`.
- **EmDash 1.3.1 → 1.7.0.** This is not just a package bump: the live blogs
  run a pinned EmDash release. It needs a new immutable tenant release, a
  canary blog and a fleet rollout, following `docs/emdash-phase3-runbook.md`.
  Plan it as its own step, with its own recovery points and its own deploy.
- **Keep as they are (npm's "latest" tag is misleading):**
  - **Legend State:** "latest" points to v2, a downgrade from the v3 beta in
    use. Move to the newest v3 beta instead.
  - **miniflare:** "latest" is a 4.x release older than the 5.x beta in use.
  - **TypeScript 6.0.3 in the Astro apps:** stays until `astro check` accepts
    TypeScript 7. Re-check this; don't force it.
- **SonicJS stays on 2.19.** It is not upgraded to 3.0 (decided 2026-12-04).
  SonicJS 3 changes the CMS data model and sign-in, and 19 production blogs
  run on it.

Verification: the commands in `docs/dependency-upgrades.md` (frozen install,
`pnpm -r typecheck`, `pnpm -r build`, the targeted test suites, the two EmDash
integration scripts against a local instance), plus one real writing session
in `dev:stack`. Then update that doc with the new baseline. Watch out:
`pnpm -r --no-bail` can silently skip workspaces after one fails
(`@types/node` drift), so read the full output, not just the exit status.

### Phase 1 — v2 shell

Status (2026-12-04): built on branch `feat/dashboard-v2-shell`; see
[../dashboard-v2.md](../dashboard-v2.md). Blog cards use a simple sketch until
Phase 5, and the composer shows a toast until Phase 3.

- `src/v2/` with a lazy route tree, the `.v2` style root, self-hosted fonts and
  the Calm design tokens.
- The four-item rail with the sliding pill, the scope switcher, the
  `V2_BASE`/`v2Path()` helper, the allow-list gate, and the "Try the new
  dashboard" / "Back to classic" links for allow-listed accounts.
- Home rendering real data, read-only: Waiting for you, Ideas, Your blogs.
- Check: `/v2` loads only for allow-listed accounts and sends everyone else to
  classic; classic pages look identical
  before and after (screenshots); the v2 chunk is not in the classic bundle.

### Phase 2 — Backend gaps G1–G7

Status (2026-12-05): built on branch `feat/dashboard-v2-backend` (stacked on
the Phase 1 branch); see [../dashboard-v2.md](../dashboard-v2.md#backend-support-phase-2).
`ready_at` is set by the web Worker's `autoWriteSession`, so content-scout needs
no change. Deploy: `pnpm dal:migrate:remote` (0025), then data-layer, then web.
G7 needed no API.

- Additive migrations and endpoints with tests: DAL tests on real SQLite, and
  API contract tests in `apps/web/test`.
- Update the API guide, Postman collection and OpenAPI file.
- Deploy order: data-layer, then content-scout (to set `ready_at`), then web.

### Phase 3 — Stories and the writing room

Status (2026-12-05): built on branch `feat/dashboard-v2-stories` (stacked on
the Phase 2 branch); see
[../dashboard-v2.md](../dashboard-v2.md#stories-and-the-writing-room-phase-3).
Publish links to the classic editor until Phase 4. Deploy: data-layer (the
`ready_at` clear no longer touches `updated_at`), then web.

- The Stories list with its sliding filter (ideas, drafting, ready, published).
- The composer creates a session (with the chosen blog, or none) and sends the
  first message.
- The writing room re-skins the existing chat and draft pieces
  (`useWriterChat`, draft versions). The blog tag above the title becomes the
  "move to blog" picker (G1). The conversation sits in a side panel on desktop
  and a bottom sheet on phones.
- This is the largest phase. Reuse the WebSocket chat hooks; don't rewrite the
  agent protocol.

### Phase 4 — Publish

Status (2026-12-05): built on branch `feat/dashboard-v2-publish` (stacked on
the Phase 3 branch); see
[../dashboard-v2.md](../dashboard-v2.md#publishing-phase-4). Publish now only
(no scheduling); LinkedIn link posts only; changing a live post first stayed
in the classic editor and moved to v2 before the switch. Deploy: web only.

- The publish dialog: pick a blog (or start one), publish now, and post to
  LinkedIn/X. "Take it elsewhere" copies it out as Markdown, HTML, LinkedIn or X.
- If the blog's EmDash site is not ready yet, say so plainly (the API already
  refuses until it is ready).

### Phase 5 — Blogs and starting a blog

Status (2026-12-05): built on branch `feat/dashboard-v2-blogs` (stacked on
the Phase 4 branch); see
[../dashboard-v2.md](../dashboard-v2.md#blogs-and-starting-a-blog-phase-5).
Autopilot and blog settings linked to the classic settings page until Phase 6.
No backend changes. Deploy: web only.

- All blogs, and one blog with a live preview. The eight Look previews are
  ported from the prototype's CSS mock-ups and show the writer's own name and
  story titles. Changing the look uses `templateId`.
- The five-step start-a-blog flow (name with availability check, look,
  topics and Autopilot, honest setting-up progress by polling provisioning,
  live). Closing the flow mid-setup keeps provisioning going and shows a toast
  when the blog is live.
- The pre-blog states (invitation page, first-run checklist). The checklist is
  worked out from real data (has a story, has a voice, has a blog, Autopilot
  on), so no server-side checklist state is needed.

### Phase 6 — Autopilot and Voice

Status (2026-12-05): built on branch `feat/dashboard-v2-autopilot-voice`
(stacked on the Phase 5 branch); see
[../dashboard-v2.md](../dashboard-v2.md#autopilot-and-voice-phase-6).
No backend changes. Deploy: web only. Weekday schedules are not offered (the
server has none). Blog settings other than Autopilot still open classic until
Phase 7.

- Autopilot inside a blog: the tappable sentence mapped onto the real schedule
  shapes and modes, the on/off switch, the safety line for `full-auto`, and the
  recent Autopilot ideas and drafts.
- Voice: learn from a URL (analyze, then save), the built-in voices with a
  sample sentence, the account default (G6) in All blogs, and the blog's own
  voice in one blog.

### Phase 7 — Everything else gets a v2 home

Status (2026-12-05): built on branch `feat/dashboard-v2-settings` (stacked on
the Phase 6 branch); see
[../dashboard-v2.md](../dashboard-v2.md#settings-phase-7). Deploy: web only
(it includes a fix to `PATCH /api/notifications/preferences`). LinkedIn and X
still return through classic `/settings`, which forwards to v2. Left in
classic: changing a post that is already live, and renaming or removing a
voice.

- Blog settings (address and custom domain, feeds, comments, delete), comment
  moderation, and account settings (billing, connections, MCP, API keys, email
  preferences).
- Until each one is ported, v2 links to the classic page for it. All of them
  must be ported before switch day.

### Phase 8 — Switch

**Done 2026-12-07, differently from the plan below:** the dashboard mounted at
`/dashboard` (the root stays the public site), classic routes and `/v2` were
dropped without redirects, and emails and the LinkedIn/X return link straight
to the dashboard. Details in [dashboard-v2.md](../dashboard-v2.md#the-switch-phase-8).
Deleting classic code is still to do. The original plan:


- Set `V2_BASE` to `''`. Add redirects from every classic URL to its new one
  (`/dashboard` → `/`, `/writing/:id` → `/stories/:id`, `/publications/:id/*`
  → `/blogs/:id/*`, `/ideas` → `/stories?filter=ideas`, `/styles` → `/voice`)
  and from `/v2/*` to the same path without `/v2`.
  - Keep `/settings` working: notification emails link to it
    (`services/notifications/src/emails.ts`).
  - Check that the `/connect/mcp` consent page and the Clerk sign-in redirects
    land in the new dashboard.
- After a grace period, delete the classic pages, components and stores that
  only they used. Update `docs/web.md`.

## SonicJS blogs stay as they are

Decided 2026-12-04: SonicJS stays in production and is not upgraded. 19 of the
25 production blogs run on it (16 of them belong to other accounts), so v2 has
to treat both kinds of blog alike:

- **Looks work for both.** `apps/publications-web` renders all eight
  templates for SonicJS blogs from `templateId`, so v2's look picker applies
  to every blog.
- **"Live" for a SonicJS blog** means `cms_provider = 'sonicjs'` and a null
  `cms_provisioning_status`. Only EmDash blogs go through provisioning, so v2
  must not show a SonicJS blog as "still setting up".
- **New blogs from v2 are EmDash** (the dashboard's default provider). The
  Agents API keeps creating SonicJS blogs for API-key callers, as it does today.

Moving these blogs to EmDash and retiring SonicJS stays possible later. The
method and the production numbers are in project memory.

## Decisions made (2026-12-04)

- `/v2` is open to allow-listed accounts only, until switch day.
- SonicJS stays on 2.19: no upgrade, no migration for now.
- "Ready for review" gets its own column, `sessions.ready_at` (G2), instead of
  being derived from existing data, so the app can tell "new" from "already
  looked at".

## Success checks for the whole project

- A writer can do everything in v2 that they can in classic today. Each classic
  route has a v2 home (the URL map above).
- Classic pages are unchanged until switch day, confirmed with screenshots and
  the existing tests.
- After the switch, every old URL, every email link and the MCP consent page
  land on the right new screen.
- `pnpm -r typecheck` and `pnpm -r build` pass on every phase's PR.
