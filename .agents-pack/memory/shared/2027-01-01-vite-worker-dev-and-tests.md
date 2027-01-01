---
title: "Vite + Worker apps: run_worker_first must not cover everything, and .dev.vars leaks into vitest"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/cold-emails"
tags:
  - "cloudflare"
  - "vite"
  - "vitest"
created_at: "2027-01-01"
updated_at: "2027-01-01"
created_by: "claude"
verified_at: "2027-01-01"
supersedes: []
superseded_by: null
---

- With `@cloudflare/vite-plugin`, `"run_worker_first": true` (or a list that covers every path) sends Vite's own module requests to the Worker in `vite dev`. They get a 404 and the page is blank. List only the pages and the API.
- `@cloudflare/vitest-plugin` reads the app's `.dev.vars`, so a developer's local settings change what tests see. Pin every variable a test depends on in `vitest.config.ts`.
- A prerendered page with a form needs its submit button disabled until hydration, and the fields' early values read before `hydrateRoot`. Otherwise a plain form submit puts the text in the URL, or hydration wipes it.

## Evidence

- `apps/cold-emails/wrangler.jsonc`, `vitest.config.ts` and `src/main.tsx`; each was seen failing and then fixed.
