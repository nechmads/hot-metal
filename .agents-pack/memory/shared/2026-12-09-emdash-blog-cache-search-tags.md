---
title: "EmDash blog: Workers Cache, search and tag pages — contracts and traps"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/emdash-blog"
  - "apps/publications-web/src/templates"
  - "services/provisioner"
tags:
  - "emdash"
  - "caching"
  - "search"
  - "tags"
  - "templates"
created_at: "2026-12-09"
updated_at: "2026-12-09"
created_by: "claude"
verified_at: "2026-12-09"
supersedes: []
superseded_by: null
---

Tenant pages are cached by Workers Cache. The bundle declares it (`cache.enabled` in
wrangler.jsonc becomes `cache_options` on the WfP upload). EmDash purges `[collection, ULID]`
on publish, edit and delete.

- **Never cache a fallback.** Pass `live && ok` to `cachePublicPage()`.
  `getEmDashCollection` returns `{entries: [], error}` on a DB failure, not a throw.
  An unchecked error gets cached as an empty blog for an hour.
- **Deploy order.** publications-web must ship before any cache-enabled bundle.
  It sends `x-hotmetal-site-version` (from `@hotmetal/shared`), and pages `Vary` on it,
  so branding and hostname changes get new cache keys.
- **Templates stay byte-identical with publications-web.** EmDash-only features use
  optional props that the SonicJS frontend never passes:
  - Header `searchUrl`
  - PostContent `tagHref`
  - PostList `ranked`
- **Horizon traps:**
  - Header-strip variables are set on `html.horizon`. A `:root` override loses on specificity.
  - Its date axis re-sorts posts by date. Relevance-ordered lists need `ranked`.
- **Tag URLs.** Astro leaves reserved characters (`%23`, `%2F`…) encoded in route params.
  `tagSlug()` therefore never emits raw symbols: it spells out `# + &`, and symbol-only
  labels get a `t-<hash>` slug.
- **Not verifiable locally:** real cache HIT/MISS, the WfP API accepting `cache_options`,
  and purge from a user worker. Confirm these on a canary (`docs/emdash-page-caching.md`).

## Evidence

- Review loop and local preview checks on branch `feature/emdash-speed-search-tags`, 2026-12-09.
- `docs/emdash-page-caching.md`, `docs/emdash-phase2-parity.md`.
