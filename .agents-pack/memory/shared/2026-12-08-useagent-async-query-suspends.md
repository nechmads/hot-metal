---
title: "useAgent with an async query re-suspends the chat every 5 minutes"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/web/src/hooks/useWriterChat.ts"
  - "apps/web/src/v2/pages/write"
tags:
  - "agents-sdk"
  - "react"
  - "suspense"
  - "chat"
created_at: "2026-12-08"
updated_at: "2026-12-08"
created_by: "claude"
verified_at: "2026-12-08"
supersedes: []
superseded_by: null
---

In `agents` 0.35 (`agents/react`), passing `query` to `useAgent` as an async
function makes the hook cache its result for `cacheTtl` (default 300 s), then
run it again on a timer, and also again on every socket reconnect. Each re-run
is a new promise read with React's `use()`, so the component suspends and the
nearest Suspense fallback replaces it. In the writing room, the chat panel
flashed "Connecting…" every 5 minutes and after every network blip.

Pass a static object (`query: { token: chatToken }`) when the value does not
expire. The writer chat token is a deterministic HMAC of the session id
(`apps/web/src/lib/chat-token.ts`), so it never needs refreshing. Do not try
`cacheTtl` as a workaround: `Infinity` overflows `setTimeout` and fires at
once, and `0` creates a new promise on every render.

## Evidence

- `useAgent` in `node_modules/.pnpm/agents@0.35.0_*/node_modules/agents/dist/react.js`
  (queryCache, `ttl = cacheTtl ?? 300 * 1e3`, the close handler's
  `deleteCacheEntry` + `setCacheInvalidatedAt`).
- A standalone repro bundling the real library, with the TTL cut to 3 s, showed
  the async-query pane return to its fallback on every expiry and reconnect;
  the static-query pane never did.
