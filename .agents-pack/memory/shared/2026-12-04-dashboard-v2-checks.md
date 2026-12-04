---
title: "Dashboard v2: keep classic untouched, and how to see v2 without signing in"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/web/src/v2"
  - "apps/web/src/styles.css"
tags:
  - "dashboard-v2"
  - "tailwind"
  - "verification"
created_at: "2026-12-04"
updated_at: "2026-12-04"
created_by: "claude"
verified_at: "2026-12-04"
supersedes: []
superseded_by: null
---

- Tailwind v4 scans every source file, so plain words in `src/v2` files added
  utilities to the classic CSS. `@source not "./v2"` in `src/styles.css` keeps
  classic byte-identical; verify by comparing `dist/client/assets/index-*.css`
  with a build where `src/v2` is moved aside.
- Classic has global `.btn` and `.dark` rules; v2 uses `vbtn` / `solid`. Check
  `src/styles.css` before naming a v2 class.
- `.st` entrance animations must use fill mode `backwards`, and popovers portal
  into V2Provider's `.v2-layer`: a held transform or opacity traps fixed menus.
- The local dev Clerk only offers Google sign-in, so an agent can't open `/v2`
  locally. A throwaway entry (an html file plus a tsx that stubs `window.fetch`
  for `/api/publications`, `/api/sessions` and per-blog ideas, sets
  `userStore$.user` with `dashboardV2: true`, and renders `V2App` in a
  `ClerkProvider` + `BrowserRouter`) lets you check layout and behaviour. The
  dev server serves `/x.html` as `/x`, so route that path. Delete it before
  committing.

## Evidence

- Phase 1 commit on `feat/dashboard-v2-shell`; `docs/dashboard-v2.md`.
