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
  - "feedback-mode"
created_at: "2026-12-04"
updated_at: "2026-12-08"
created_by: "claude"
verified_at: "2026-12-08"
supersedes: []
superseded_by: null
---

- Tailwind v4 scans every source file, so plain words in `src/v2` files added
  utilities to the classic CSS. `@source not "./v2"` in `src/styles.css` keeps
  classic byte-identical; verify by comparing `dist/client/assets/index-*.css`
  with a build where `src/v2` is moved aside.
- Classic has global `.btn`, `.dark` and `.prose` rules; v2 uses `vbtn` /
  `solid` and `vprose`. Check `src/styles.css` before naming a v2 class.
- Streamdown (`MemoizedMarkdown`) renders bold as
  `span[data-streamdown=strong]` and links as `button[data-streamdown=link]`
  with Tailwind classes v2 doesn't load; style those selectors in `v2.css`.
- `.st` entrance animations must use fill mode `backwards`, and popovers portal
  into V2Provider's `.v2-layer`: a held transform or opacity traps fixed menus.
- The local dev Clerk only offers Google sign-in, so an agent can't open the
  dashboard (`/dashboard`, `/v2` before 2026-12-07) locally. A throwaway
  entry (an html file plus a tsx that stubs `window.fetch`
  for `/api/publications`, `/api/sessions` and per-blog ideas, sets
  `userStore$.user`, and renders `V2App` in a
  `ClerkProvider` + `BrowserRouter`) lets you check layout and behaviour. The
  dev server serves `/x.html` as `/x`, so route that path. Delete it before
  committing.
- For the writing room (Phase 3), a separate Vite config under the gitignored
  `apps/web/node_modules/.v2-harness/` aliases `@/lib/api`, `@clerk/react`,
  `agents/react`, `@cloudflare/ai-chat/react` and `@hotmetal/analytics` to
  in-memory mocks, so chat, drafts and failures (`?fail=save`) can be driven
  without a Worker. Set `publicDir` to `apps/web/public` or the fonts 404. It
  lives in node_modules, so a fresh install deletes it. The alias replaces the
  whole module: every `@/lib/api` function v2 imports needs a mock, or the room
  fails to load. Vite pre-bundles the mocks, so after editing one, stop the
  server and delete `apps/web/node_modules/.vite` before starting it again.
- A screen-reader-only (`.sr`, absolutely positioned) label inside a hidden or
  zero-width pane escapes it unless the pane is `position: relative`; on
  phones it made the page wider than the screen and pushed fixed overlays off
  the edge. Check `document.documentElement.scrollWidth` at 375px.
- `reloadPubs()` sets `pubs` to null while it loads; update one blog with
  `upsertPub` (and `watchSetup` for one being set up) instead of reloading the
  list under an open menu.
- The start-a-blog flow renders over a still-mounted page (`state.bg`). Any
  state change that makes that page navigate (BlogsPage's `<Navigate>` when
  the scope becomes one blog) moves the real URL and closes the flow, so the
  flow sets the scope only as it unmounts.
- Modals can overlap (the Publish dialog animates out as the flow opens).
  Use `lockScroll()` / `restoreFocus()` from `shell/scrollLock.ts`; saving and
  restoring `overflow` per modal left the page locked, and the dialog's focus
  restore pulled focus out of the flow.
- In the harness, a scripted `.click()` doesn't focus the button, so focus
  return can't be checked that way; use a real click.
- The app and the harness run under StrictMode, so mount effects run twice in
  development. Read a modal's opener on the first render
  (`useState(() => document.activeElement)`), not in an effect: the second
  run sees the modal's own field. A ref an unmount cleanup sets (the flow's
  `gone`) must be reset when the effect mounts again.
- After editing a component, hot reload can keep old callbacks; reload the
  page before trusting a focus or keyboard check.
- A page behind the flow stays mounted, so data the flow changes must reach
  it through context (`noteStoryMoved`), not a remount key. Ignore an event
  already in context when the page mounts: what it loaded is newer.
- The harness aliases `cloudflare:workers` to a stub mock. Without it Vite's
  dependency scan fails on `@hotmetal/shared` (its logger imports it), skips
  pre-bundling, and the page is blank (`createRoot` fails in react-dom).
- In the browser pane, focus events (`focus`, `blur`, `focusout`) don't fire
  while the pane's window isn't focused, though `document.activeElement` still
  updates. To check a blur handler, dispatch
  `new FocusEvent('focusout', { bubbles: true, relatedTarget })` on a control.
- Setting `disabled` on the focused control (a Save button while saving) drops
  focus to `<body>`. Use `aria-disabled` plus a guard. When a control unmounts,
  move focus to what replaces it in an effect after the commit, not in a
  `requestAnimationFrame` queued before the state update renders.
- Several optimistic saves to one record (the Autopilot sentence) must go
  through a queue, one request at a time. Revert to the last state the server
  confirmed and drop the saves queued behind a failure; "only the latest
  answer counts" leaves the page and the server disagreeing.

- v2 has its own short class names too: grep `v2.css` before adding one.
  A new `.srow` collided with the Stories row, and a `.danger` wrapper also
  matched every `.vbtn.danger` button (48px margin, so a two-tap Delete moved
  away from the cursor).
- Harness mocks must return copies (`db.pubs.map(p => ({ ...p }))`). Handing
  React the objects the mock later mutates hides bugs where the page
  compares old and new values (the domain going live didn't re-render).
- When a dialog closes and its opener unmounts, the Dialog's cleanup gives
  focus to `<main>`. A `requestAnimationFrame` refocus can run before that
  unmount and lose. Use `shell/useRefocus.ts`, which runs after the commit.
- LinkedIn/X OAuth comes back to `/dashboard/settings?connected=…#sharing`
  (publisher `settingsUrl()`); the classic `/settings` hop and
  `lib/oauth-return.ts` were removed at the switch (2026-12-07).
- Analytics (`AnalyticsManager.track`) goes after the request succeeds; with
  `usePubSave`, in `save(...).then((ok) => ...)`. `apps/web` vitest is
  node-only (`test/**/*.spec.ts`, no component rendering), so put any logic
  that decides what to report in a pure helper and test that
  (`autopilotReport` in `pages/blogs/autopilot.ts`). Where each event is sent
  is listed in `docs/analytics.md`; `Signed In`/`Signed Up` were never sent,
  even by classic.
- For a layout-only check (CSS or one self-contained component), no mocks are
  needed: a throwaway `index.html` + `main.tsx` that imports `v2.css` and the
  component, served by a minimal Vite config (just `@vitejs/plugin-react`) on
  its own `strictPort`, is enough. Another session's dev server often holds
  5173. Delete it before committing.
- A grid child that switches to `position: fixed` (the chat bottom sheet
  below 900px) leaves the grid, and the next children auto-place into its
  cells. Give `.wbody` children explicit `grid-area`s.
- Since the switch (2026-12-07) the mock-`fetch` harness needs two changes.
  `V2App`'s routes are relative, so render it under
  `<Routes><Route path="/dashboard/*" element={<V2App />} /></Routes>` (at
  the root the main area is blank). And a real `ClerkProvider` now redirects
  to `/sign-in`, so alias `@clerk/react` to a stub (`UserButton = () => null`,
  `useUser`) in a separate Vite config (react + tailwind plugins, no
  Cloudflare plugin, own port) instead of wrapping in `ClerkProvider`.

- Copying the harness from another worktree (2026-12-08): its `main.tsx`
  still imported the deleted `lib/oauth-return`, and the `@/lib/api` mock
  lacked `startTalk`/`endTalk`. Diff the names v2 imports from `@/lib/api`
  against the mock's exports before starting it. Vite doesn't watch files
  under `node_modules`, so restart the harness after editing its entry.
- In the browser pane, a background tab barely runs timers or paints:
  screenshots show half-faded entrance animations and lists that never load.
  Front the tab (`tabs_select`) before judging a layout.
- Responsive checks: the pane's `mobile` preset (and any width under 768)
  also emulates touch, so `hover: none` and `pointer: coarse` rules apply; the
  `tablet` preset and wider do not. Fields under 16px make iOS Safari zoom on
  focus, so v2 forces 16px under `pointer: coarse` (see "Phones and tablets"
  in `docs/dashboard-v2.md`).

- Streamdown's draft HTML has no text between top-level blocks (only list
  items get a "\n" node), so the `.vprose` text nodes joined read
  "Why nowThird." for an h2 followed by a paragraph. Anything that grows a
  selection or matches words across that text must stop at block edges
  (feedback mode's `anchorFor` checks `blockOf` for both characters).
- Selection UI on touch: a touch that scrolls, or a long-press selection on
  Android Chrome, ends in `pointercancel`, not `pointerup`. Gate "wait for the
  button to come up" on mouse pointers only and follow touch through
  `selectionchange`.
- An inline editor box (feedback notes) that saves on outside `pointerdown`
  must skip the controls that toggle it (their click would reopen it), and
  keep typed text on unmount and on focus leaving. Reset its "settled" ref on
  mount, or StrictMode's first cleanup marks it settled for good.
- Browser pane: after a scroll or a box's `scrollIntoView`, coordinate clicks
  miss. Click by `find` ref instead. The writing-room harness can be copied
  from another worktree's `apps/web/node_modules/.v2-harness/` (change its
  port, drop `./audit` if present).
- Browser pane: script-made selections and `el.focus()`/`el.blur()` don't
  prove a mouse flow. The pane runs as a background page, so focus and blur
  events may never fire. Check selection and focus UI with real
  `left_click_drag` and clicks. The real-agent test passed, but the first
  hands-on mouse test failed: the writer typed in the always-visible tray box
  instead of using the small Comment button.

## Evidence

- Phase 1 commit on `feat/dashboard-v2-shell`; `docs/dashboard-v2.md`.
- Phase 3 on `feat/dashboard-v2-stories`: bold and links rendered unstyled in
  the room until `v2.css` targeted the `data-streamdown` selectors.
- Phase 4 on `feat/dashboard-v2-publish`: the chat box's `.sr` label made the
  page 403px wide at 375px until `.chat` got `position: relative`.
- Phase 5 on `feat/dashboard-v2-blogs`: Publish dialog → "Start a blog" left
  focus on the flow box instead of the name field until `restoreFocus` skipped
  restoring when another modal had focus. Harness flags added: `?novoice`,
  `?setupfail`, `?fail=slug|blog|blogquota|look|topic`.
- Phase 6 on `feat/dashboard-v2-autopilot-voice`: review found overlapping
  Autopilot saves could leave the switch On while the server had Off; fixed
  with the save queue. Harness flags added: `?tier=growth`, `?default=<id>`,
  `?fail=save|topics|topicquota|toggle|scout|styles|analyze|stylequota|me`.
- Phase 7 on `feat/dashboard-v2-settings`: the `.srow` and `.danger` clashes
  above. Harness flags added: `?domain`, `?domainok`, `?domainfail`,
  `?plan=growth|canceled|past_due`, `?nosocial`, `?expired`,
  `?fail=comments|approve|cdelete|delete|domain|portal|cancel|conns|disconnect|oauth|prefs|pref|keys|newkey|revoke|mcp|narrow`.
- Writing-room split (2026-12-07, commit `9d87cc3`): a minimal harness checked
  the 50/50 split, dragging, keyboard and the phone sheet; explicit grid areas
  kept the draft in column 3 while the sheet was open.
- Idea details on Stories (2026-12-08): the harness above checked open/close,
  keyboard, `?idea=` arrival from Home and the 375px layout.
- Feedback mode (2026-12-08, commit `3f76380`): the block-edge, `pointercancel`
  and toggle/unmount pitfalls above came from code review; the block-edge and
  editor-box fixes were checked in the harness, while touch was not tried on a device.
