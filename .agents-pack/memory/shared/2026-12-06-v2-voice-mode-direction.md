---
title: "v2 voice mode (Talk): ideation + research, GPT-Live prototype built"
kind: "decision"
status: "active"
visibility: "shared"
applies_to:
  - "apps/web/src/v2/pages/write"
  - "apps/web/src/agent/writer-agent.ts"
tags:
  - "voice-mode"
  - "dashboard-v2"
  - "realtime"
created_at: "2026-12-06"
updated_at: "2026-12-07"
created_by: "claude"
supersedes: []
superseded_by: null
---

Scope decided by the user: live voice in the v2 writing room is for the
**before-writing** part: pinging ideas **and research**. Research stays in the
voice conversation (including `research_topic`; it usually finishes in under a
minute, and the agent can say "give me a minute to look things up"). The
moment the user settles on the plan and the writer starts the **first draft**,
voice closes and the conversation continues in the text chat.

The user prefers realtime speech-to-speech models over a cascaded
STT → LLM → TTS pipeline. On 2026-12-07 a prototype called **Talk** was built
on OpenAI GPT-Live (`gpt-live-1.1`) with client delegation to the Claude
WriterAgent; see `docs/dashboard-v2.md` ("Talk") and `docs/API_GUIDE.md`.
It is gated by `OPENAI_API_KEY` + `TALK_ALLOWLIST` and has not yet been tried
against the live API (latency logs: `setupMs`, `backendMs`).
`gpt-realtime-2.1` with a server sideband is the single-model fallback.

Pitfalls from the 2026-12-06 research (re-check docs; these move fast):

- ElevenLabs "Eleven Realtime" v1 Mini/Max is cascaded internally per its own
  docs and cannot use a Custom LLM or Speech Engine, so Claude can't be the
  brain there.
- GPT-Live: a hangup through `/v1/live/sessions/{id}/hangup` reaches the
  browser as `session.closed` with reason `close_requested`, not
  `remote_hangup` (that means the primary connection ended). A sideband
  detaching is not documented to end the call, so the server hangs up itself.
- The research tools in `apps/web/src/tools/research.ts` never throw: a failed
  search or crawl returns `{ success: false, error }`. Anything that judges a
  tool call's outcome (Talk's research trail does) must check that field.
  News results carry their address as `link`, not `url`.
- Talk's research trail reaches the browser as `talk-activity` messages on the
  story's agent WebSocket (`this.broadcast`); the chat client ignores unknown
  message types and `useAgent` hands them to `onMessage`.
- Call length is per plan, decided by the user 2026-12-07: Creator 10,
  Growth 30 minutes (Enterprise set to 60 by the agent, not by the user):
  `talkMinutesPerCall` in `packages/shared/src/tiers.ts`.
- Daily call cap per plan (`talkCallsPerDay`: 3 / 10 / 30, the agent's
  suggestion, approved by the user 2026-12-07), counted by the `TalkQuota`
  Durable Object (shares `DailyQuota` with `ImageQuota`). `TALK_ALLOWLIST` is
  a var in `apps/web/wrangler.jsonc` (the user's call: not a secret), `*` =
  everyone; `OPENAI_API_KEY` is a secret on the `hotmetal-web` Worker.
- A Durable Object holding a long call must hold `this.keepAlive()` (Agents
  SDK). The captions travel browser↔OpenAI directly and the research trail is
  the agent *sending*, so neither counts as activity for the object; only
  OpenAI's events on its own outbound socket reach it, and an outbound
  connection stops preventing eviction after 15 minutes.
- Talk after a draft (decided by the user 2026-12-07): the mic stays after
  each draft so the writer can talk through changes; the call hands off to the
  text chat, which saves a new version. The user wants the voice agent to get
  the whole conversation and, with a draft, the text chat's own draft tools.
  How that maps onto GPT-Live: Claude (backend) gets the full chat plus
  read-only `get_current_draft` / `get_draft` / `list_drafts` (never
  `save_draft`); the voice model gets the draft in its instructions and as
  much recent chat as fits its starting history.
- GPT-Live limits (docs read 2026-12-07, live-conversations guide):
  instructions ≤ 16,384 tokens and immutable after start; starting `input`
  ≤ 128 messages and 8,192 tokens; 128k context, and past 90% it restarts the
  voice engine with the instructions + ~8,192 tokens of history (so durable
  context belongs in instructions). After start only
  `session.instructions|thinking|commentary.append` (500 tokens each) add
  context. Budgets are estimated in `prompts.ts` `estimateTokens`.
- Revising by voice, the partner must collect agreed changes and confirm
  before handing off; agreeing to one change is not a hand-off.
- "Voice" already names writing styles in v2 (`src/v2/pages/voice/`); the
  spoken-conversation feature needs a different name in UI and code.

## Evidence

- Research session 2026-12-06 (OpenAI developers.openai.com live/realtime
  guides and pricing; elevenlabs.io realtime-models page; aistudio.google.com
  Live API docs).
