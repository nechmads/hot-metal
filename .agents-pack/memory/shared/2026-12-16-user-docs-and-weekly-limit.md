---
title: "User docs: where they live, and facts that are easy to get wrong"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/docs"
  - "apps/web/src/bl/generation.ts"
  - "apps/emdash-blog"
tags:
  - "docs"
  - "quota"
  - "feeds"
created_at: "2026-12-16"
updated_at: "2026-12-16"
created_by: "claude"
verified_at: "2026-12-16"
supersedes: []
superseded_by: null
---

The user docs (docs.hotmetalapp.com) are `apps/docs`; how to add a page, the
sidebar and old-URL redirects are in `apps/docs/README.md`. Rewritten for the
current dashboard on 2026-12-16.

Easy mistakes when writing about the product:

- **The weekly limit blocks your own first publish too.** `checkPostsPerWeekQuota`
  in `lib/quota.ts` looks like the only check, but `quota()` in
  `bl/generation.ts` runs on every first publish (`!record.cmsPostId`). Updates
  never count. Pending async API draft requests only hold places against other
  async requests.
- **EmDash blogs serve only `/rss` and `/atom`** (excerpts). There is no
  `/rss/full` or `/atom/full`, and the feed switches in blog settings do nothing
  there yet.
- **The default author falls back to a hard-coded `'Shahar'`**
  (`services/data-layer/src/domains/publications.ts`) when none is sent.
- **Webhooks are signed with the server's `INTERNAL_API_KEY`**, so users can't
  verify them; `scout.completed` is listed in `openapi-spec.ts` but never sent.
- The layout already renders the page title as an H1; don't repeat it in MDX.

## Evidence

- Code reads during the 2026-12-16 docs rewrite (commit `11cf830`).
