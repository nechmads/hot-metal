# Dashboard v2 ("Calm")

The new dashboard lives at `/v2` in `apps/web`, next to the classic one, until
switch day. The design is the Calm prototype in
`design-prototypes/dashboard-ux-2026-12-04/04-calm/`; the build plan, URL map,
backend gaps and phases are in [plans/dashboard-v2.md](plans/dashboard-v2.md).

## Who can open it

Only allow-listed accounts. `apps/web` reads the `DASHBOARD_V2_ALLOWLIST`
Worker secret (Clerk user IDs and/or emails, comma- or whitespace-separated)
and returns `dashboardV2: true|false` from `GET /api/me`
(`src/lib/dashboard-v2-access.ts`). Unset means nobody.

- `/v2/*` renders `DashboardV2Route`, which sends anyone without
  `dashboardV2` to `/dashboard` before the v2 code is downloaded.
- Allow-listed accounts see "Try the new dashboard" in the classic sidebar and
  "Classic" in the v2 rail.
- The flag only picks the UI. Every API the v2 pages call is authorized per
  request exactly as for classic.

```sh
cd apps/web && wrangler secret put DASHBOARD_V2_ALLOWLIST   # e.g. user_2abc,ada@example.com
```

Locally, add the same key to `apps/web/.dev.vars`.

## How the code is laid out

- `src/v2/` holds everything: `V2App.tsx` (routes, relative to `/v2/*`),
  `shell/` (rail, scope switcher, popover, shared context and toasts),
  `pages/`, `data/` (loading hooks) and `lib/` (small helpers).
- **One-way imports.** v2 may import classic API functions, types and stores
  (`@/lib/api`, `@/stores/user-store`). Classic code never imports from
  `src/v2`; the only reference is the `lazy()` import in
  `components/auth/DashboardV2Route.tsx`.
- **One lazy chunk.** The build emits `V2App-*.js` and `V2App-*.css`; the
  classic `index-*` bundle contains no v2 code or CSS. Check after a build:
  `grep -c "What do you want to write about" dist/client/assets/index-*.js`
  should print 0.
- **Scoped styles.** `src/v2/v2.css` hangs every rule off `.v2` (keyframes are
  prefixed `v2-`). Once the chunk's CSS loads it stays in the page after the
  user goes back to classic, so an unscoped rule would restyle classic.
  `src/styles.css` also has `@source not "./v2"`, so Tailwind never turns
  words in v2 files into extra classic utilities (without it the classic CSS
  changed when v2 was added). The
  fonts (Geist, Literata, Bricolage Grotesque) are self-hosted in
  `public/fonts/v2/`.
- **Links.** Every v2 link goes through `v2Path()` in `src/v2/paths.ts`
  (`V2_BASE = '/v2'`). `destinations` in the same file says where a story, idea
  or blog opens until its v2 screen exists (classic pages today); each later
  phase repoints one entry.
- **Scope.** "All blogs" or one blog, remembered per user in `localStorage`
  (`hotmetal:v2:scope:<userId>`). Blogs have no stored colour, so
  `assignBlogColors()` (`src/v2/lib/blog-color.ts`) gives each one a colour
  from its ID, stepping to the next free colour so a writer's blogs never
  share one; blogs are placed oldest first, so a new blog never recolours an
  older one.

## Status

Phase 1 (shell) is built: the rail with the sliding pill, the scope switcher,
and Home with real data (stories in progress, new ideas per blog, your blogs).
The composer is visible but does not start stories yet (Phase 3), Home does
not show "Ready for review" yet (the data arrives in Phase 2; the UI uses it in
Phase 3), and blog cards show a simple sketch until the look previews arrive
(Phase 5). Stories,
Blog, Voice and Settings are placeholders that link to the classic pages.

Phase 2 (backend) adds what the new screens need. Each change is additive, so
classic keeps working unchanged. Endpoint details are in
[API_GUIDE.md](API_GUIDE.md#dashboard-v2-endpoints).

## Backend support (Phase 2)

| Gap | What exists now |
| --- | --- |
| G1 Move a story | `PATCH /api/sessions/:id { publicationId }` moves a story to another blog you own, or to none (`null`). Published stories can't move (409): their post lives in the old blog's CMS. |
| G2 Ready for review | `sessions.ready_at` (migration `0025`). Set when a draft is written *for* the writer: after any successful auto-write (`autoWriteSession`, so Autopilot and the Agents API generate endpoint). Cleared on publish, when the writer chats in the story, and by `PATCH { readyAt: null }` (v2 sends this when the story is opened). |
| G3 Ideas across blogs | `GET /api/ideas?status=`, one query over every blog the caller can read. |
| G4 Template and tagline | Create stores `templateId` and `tagline`; PATCH accepts `tagline` (≤ 160 characters, empty clears). |
| G5 Blog address | `GET /api/publications/slug-available?slug=` → `available`, or `reason`: `invalid`, `reserved`, `taken`. Create and rename refuse an unavailable slug with 409, and a unique index on `publications.slug` backs it up. |
| G6 Account default voice | `users.default_style_id`, read on `GET /api/me` and set with `PATCH /api/me { defaultStyleId }`. The writer uses the story's voice, then the blog's, then this. |
| G7 Published stories | No API change: `GET /api/sessions?status=completed` (with `cmsPostId`). Posts written outside Hot Metal stay on the blog page. |

Decisions and why:

- **Publishing from the chat is now recorded on the session.** The writer's
  publish tool used to update only the agent's own state, so D1 still showed
  the story as unpublished. That made "published stories can't move" (G1) and
  "published = completed with `cmsPostId`" (G7) wrong for chat publishes. It now
  writes `status: completed` and `cmsPostId`. For older chat publishes the
  agent refuses to follow a move, since it knows the post's blog.
- **Moves wait for Agents API jobs.** A story still being written by a queued or
  running generation job can't move: the job may auto-publish to its blog.
- **Ready is set in the web Worker, not content-scout.** Every path that writes
  a draft without the writer in the room goes through `autoWriteSession`, so
  one line covers Autopilot and the Agents API. content-scout is unchanged, and
  the deploy order is just data-layer, then web.
- **The writer agent re-reads the story before each turn.** The agent caches
  the story's blog and voice when it starts. A move from the dashboard would
  otherwise keep using the old blog's voice until the agent restarted, so
  interactive turns and Autopilot writes refresh both from the database first.
  MCP turns already did this.
- **Addresses are global and some are reserved.** A blog is served at
  `<slug>.hotmetalapp.com`, matched by slug alone, so two blogs can't share one.
  Real subdomains (`www`, `cms`, `images`, ...) win over the wildcard, so those
  names are refused. Production had no duplicate or reserved slugs on
  2026-12-05. The availability answer only says "taken", never whose blog it is.
- **The default voice is a dashboard setting.** The Agents API `/me` and MCP
  profile don't show it. MCP writer turns may use it, since it is the writer's
  own voice rather than another blog's.
