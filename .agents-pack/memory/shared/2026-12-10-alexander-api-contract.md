---
title: "Alexander API: match its snake_case schemas; search has no provider fallback"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "packages/shared/src/alexander-api.ts"
  - "apps/web/src/tools/research.ts"
  - "services/content-scout/src/steps/search.ts"
tags:
  - "alexander"
  - "research-tools"
  - "search"
created_at: "2026-12-10"
updated_at: "2026-12-10"
created_by: "claude"
verified_at: "2026-12-10"
supersedes: []
superseded_by: null
---

Hot Metal's Alexander client must match Alexander's Zod schemas in the
`alexander-ai` repo (`src/shared/schemas/*.ts` on `origin/main`). They use
snake_case. Unknown fields are silently dropped, and bad enum values return a
400 (a 500 before Alexander PR #51).

- `/crawl`: `mode` is `auto|fetch|extract|render` and `output` is
  `markdown|text|html|structured`. Until 2026-12-10, `crawl_url` sent
  `mode: 'markdown', output: 'all'`, so it never worked.
- `/search`: takes `max_results` (1-50) and `exclude_domains`. Alexander picks
  ONE provider per query (Exa when the query has a question word or more than 5
  words, otherwise Serper) and does not fall back when that provider fails. When
  Exa runs out of credits, most agent searches fail with a 500, but short
  queries still work.
- `/research`: levels are `fast|standard|deep`. Only `fast` answers in one
  call. `standard` and `deep` return `201 {job_id, status_url, result_url}`;
  the job never receives the level, so `budgets.time_seconds` is the only thing
  that bounds it (without one it ran 6.3 min). The job checks the budget only
  between iterations, and one page batch can take up to 5 min, so cancelling
  early loses the answer. `research_topic` polls the job
  (`AlexanderApi.waitForResearchJob`); voice mode, auto-write and delegated MCP
  turns are `fast` only (`quickResearchOnly`), because they can't wait minutes.

The client throws away Alexander's error body, so the agent sees only the HTTP
status. To get the real error message, repeat the call with curl using
`ALEXANDER_API_KEY` from the main checkout's `apps/web/.dev.vars`.

## Evidence

- Live calls on 2026-12-10 (fast took 13 s; standard with a 150 s budget took 212 s), commit `98ac1b3` (crawl/search params), and `packages/shared/test/alexander-research-job.spec.ts`.
