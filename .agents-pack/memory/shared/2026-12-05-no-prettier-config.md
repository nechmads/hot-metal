---
title: "apps/web has no Prettier config; default Prettier rewrites whole files"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/web/src"
tags:
  - "formatting"
  - "prettier"
created_at: "2026-12-05"
updated_at: "2026-12-05"
created_by: "claude"
verified_at: "2026-12-05"
supersedes: []
superseded_by: null
---

The repo has no `.prettierrc`. `npx prettier --write` with defaults switches
`apps/web` files to double quotes and semicolons, turning a small change into a
1,000-line diff.

If you format, use `--no-semi --single-quote`: that reproduces
`src/bl/generation.ts` and `src/api/sessions.ts` exactly. `src/bl/content.ts`
and `src/tools/cms-publish.ts` are not Prettier-clean even then, so don't run
Prettier on them; match the surrounding style by hand.

## Evidence

- Checked 2026-12-05 by formatting the committed files with each option set
  and diffing (branch `feat/dashboard-v2-backend`).
