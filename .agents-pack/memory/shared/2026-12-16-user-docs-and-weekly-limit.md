---
title: "User docs, the weekly limit, and feed switches: facts easy to get wrong"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/docs"
  - "apps/web/src/bl/generation.ts"
  - "apps/web/src/tools/cms-publish.ts"
  - "services/content-scout/src/steps/auto-write.ts"
  - "apps/emdash-blog/src/lib/feeds.ts"
  - "apps/publications-web/src/lib/feeds.ts"
  - "services/data-layer/src/domains/webhook-secrets.ts"
tags:
  - "docs"
  - "quota"
  - "feeds"
  - "deploy-order"
created_at: "2026-12-16"
updated_at: "2026-12-16"
created_by: "claude"
verified_at: "2026-12-16"
supersedes: []
superseded_by: null
---

The user docs (docs.hotmetalapp.com) are `apps/docs`; how to add a page, the
sidebar and old-URL redirects are in `apps/docs/README.md`.

- **The weekly limit counts every first publish, on every path.**
  `checkPostsPerWeekQuota` in `lib/quota.ts` is unused, but `quota()` in
  `bl/generation.ts` guards the room/API/MCP publish, and the writer chat's
  `publish_to_cms` tool checks it too (it didn't before 2026-12-16). Updates
  never count. Pending async API draft requests only hold places against other
  async requests.
- **Autopilot's cadence is not the quota.** `checkCadence` compares the blog's
  number against published stories *plus* unpublished drafts written from ideas
  this week (`countUnpublishedIdeaDraftsForWeek`); the plan limit counts
  published only. content-scout calls that DAL RPC, so **deploy data-layer
  before content-scout**.
- **Feed switches:** a full-post feed that is off answers 404; an excerpt feed
  that is off redirects to the full-post feed when that is on (every template
  hard-codes `/rss` links), else 404. Pages advertise the feed via
  `feedDiscoveryUrl`. With both off, template "RSS" links still 404 (known gap).
- **`cmsPublicationId` must never be client-writable**: post listing and
  ownership checks trust it. `updatePublication` ignores it.
- **Webhooks are signed per account** (since 2026-12-16): `users.webhook_secret`
  (migration 0028, encrypted with `TOKEN_ENCRYPTION_KEY`), made on first use,
  shown/rotated in Settings > API keys. Delivery fetches it by the job's
  `userId` on every callback step. **Deploy order: migration 0028 remotely,
  then data-layer, then web**; web first makes every webhook delivery fail.
- To see the v2 dashboard without signing in, the mock harness in another
  worktree's `apps/web/node_modules/.v2-harness/` can be copied in; add mocks
  for any new `@/lib/api` calls (see `2026-12-04-dashboard-v2-checks.md`).
- The docs layout already renders the page title as an H1; don't repeat it.
- **Deploying web, content-scout, docs or publications-web needs
  `CLOUDFLARE_ACCOUNT_ID=2174498561748c927a0b968e44a56754`**: the wrangler login
  sees two accounts, and only data-layer/provisioner/dispatch pin `account_id`.
  Without it wrangler stops before uploading ("More than one account").
- **SonicJS post dates are mixed**: cms-admin returns `createdAt`/`updatedAt` as
  Unix seconds in a digit string (`String(row.created_at)`), `publishedAt` as
  ISO. `new Date("1771791408")` is invalid, and a throwing `toISOString()` in
  an Astro endpoint shows up as an *empty* 404 (find it with `wrangler tail`).
  publications-web reads every post date through `src/lib/dates.ts`
  (`parsePostDate`/`firstPostDate`/`postDateIso`); use it for any new date code.
  This broke legacy `/atom` and `/sitemap.xml` until 2026-12-16.
- **EmDash fleet** is on release `emdash-1.7.0-hotmetal.df2851eb9575` since
  2026-12-16 (full-post feeds + feed switches): 8 ready tenants, workingdraft
  canary first, same migration set so no backups were needed. Blogs with both
  feeds off (`burnout`, `nature-as-teacher`) now answer 404 on every feed.

## Evidence

- Docs rewrite PR #90; bug-fix branch `claude/fix-docs-audit-bugs`
  (commits `20cfaa3`, `c1ccee6`) with tests in `cms-publish-tool.spec.ts`,
  `content-bl.spec.ts`, `publish-quota-dal.spec.ts`; webhook secrets in
  `webhook-secrets-dal.spec.ts`, `webhook-secret-http.spec.ts`,
  `generation-infrastructure.spec.ts`.
