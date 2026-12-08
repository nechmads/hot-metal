# Project memory

High-value orientation notes. One line per memory.

- [Blog templates must survive a missing image and an arbitrary accent hex](shared/2026-09-06-blog-template-constraints.md) — the two publication-level variables that break templates which look fine on `looking-ahead`.
- [Four frontend pitfalls verified in this repo's templates](shared/2026-09-06-frontend-pitfalls.md) — static imports putting every template's CSS on every page (was live on looking-ahead; fixed with `?url` + `<link>`), no-`method` forms leaking fields into the URL, `overflow-x: hidden` killing sticky, negative-`rootMargin` scroll-spy, scroll reveals breaking print.
- [Capturing long pages: Chrome's 16384px limit and sips crop offsets](shared/2026-09-06-screenshot-capture.md) — how to get trustworthy screenshots of tall pages for design review.
- [Current dependency and two-frontend upgrade contracts](shared/2026-10-29-dependency-upgrade-contract.md) — publications-web holds the `*.hotmetalapp.com` wildcard for legacy publications; emdash-blog is the per-tenant fleet. How to tell which serves a given slug.
- [EmDash fleet upgrades require paired migrations and recovery evidence](shared/2026-09-29-emdash-fleet-upgrade-safety.md) — ship the generated migration manifest with each immutable tenant bundle; require per-tenant D1/R2 recovery references and a successful boot before advancing metadata.
- [apps/web must be built with apps/web/.env](shared/2026-09-07-deploying-apps-web-from-a-worktree.md) — the gitignored file holds 8 VITE_* vars Vite inlines at build time; a worktree lacks it and the dashboard dies on boot with a Clerk error.
- [Design-review capture: fold shots, captureBeyondViewport, and viewport-dependent layout](shared/2026-09-07-design-capture-pitfalls.md) — four capture traps that produced false critic findings in the second template exploration; viewport shots must not use captureBeyondViewport.
- [Blog templates: the round-two component contract](shared/2026-09-07-template-contract.md) — what a new publication template must satisfy to compile and render in BOTH frontends.

- [October 2026 upgrade safeguards](shared/2026-10-29-dependency-upgrade-contract.md) — Astro upstream fix, compiler compatibility, and FTS5-safe recovery; check live fleet metadata before inferring deployment from PR text.
- [EmDash 1.7 rollout: exact Tiptap pins, migration 095 precheck](shared/2026-12-04-emdash-1-7-rollout.md) — never override the EmDash admin's Tiptap pins; precheck for plugin-storage unique indexes before 095; current fleet release.
- [Dashboard v2: keep classic untouched; preview v2 without sign-in](shared/2026-12-04-dashboard-v2-checks.md) — Tailwind `@source not "./v2"`, classic `.btn`/`.dark`/`.prose` collisions, Streamdown's data-attribute markup, popover layer, and mocked preview harnesses.
- [No Prettier config in apps/web](shared/2026-12-05-no-prettier-config.md) — default `prettier --write` rewrites whole files; use `--no-semi --single-quote`, and never on `bl/content.ts` or `tools/cms-publish.ts`.
- [v2 voice mode (Talk): ideation + research, GPT-Live prototype built](shared/2026-12-06-v2-voice-mode-direction.md) — voice covers ideas and research, closes when the first draft starts; GPT-Live prototype "Talk" built 2026-12-07, not yet tried live; GPT-Live hangups arrive as `close_requested`; "Voice" already means writing styles.
- [useAgent with an async query re-suspends the chat every 5 minutes](shared/2026-12-08-useagent-async-query-suspends.md) — `agents/react` re-runs an async `query` every `cacheTtl` (5 min) and on reconnect, flashing the Suspense fallback; pass a static object for non-expiring tokens.
- [Prod logs for hotmetal-web, and fal Seedream timing](shared/2026-12-08-prod-logs-and-fal-timing.md) — read Workers Logs and fal history in the dashboards via Chrome (API tokens lack the scope); 4 images in one fal call took 141 s, so it is one call per image now.
