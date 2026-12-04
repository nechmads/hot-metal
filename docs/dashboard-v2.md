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
  `blogColor()` derives a stable one from the blog ID.

## Status

Phase 1 (shell) is built: the rail with the sliding pill, the scope switcher,
and Home with real data (stories in progress, new ideas per blog, your blogs).
The composer is visible but does not start stories yet (Phase 3), there is no
"Ready for review" state until `sessions.ready_at` lands (Phase 2, G2), and blog
cards show a simple sketch until the look previews arrive (Phase 5). Stories,
Blog, Voice and Settings are placeholders that link to the classic pages.
