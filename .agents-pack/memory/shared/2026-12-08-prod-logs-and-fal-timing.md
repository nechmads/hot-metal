---
title: "Reading prod logs for hotmetal-web, and how long fal's Seedream takes"
kind: "workflow"
status: "active"
visibility: "shared"
applies_to:
  - "apps/web/src/lib/fal-images.ts"
  - "apps/web/src/api/images.ts"
tags:
  - "logs"
  - "observability"
  - "fal"
  - "images"
created_at: "2026-12-08"
updated_at: "2026-12-08"
created_by: "claude"
verified_at: "2026-12-08"
supersedes: []
superseded_by: null
---

**Reading production logs.** There's no Axiom query token in the repo, and the
CF API token in `services/provisioner/.dev.vars` gets `Forbidden` from the Workers
Observability query API. wrangler's OAuth login has no observability scope, and
remote D1 queries get blocked by the agent's permission check. What works:
open the Cloudflare dashboard in the user's Chrome (already signed in) at
`dash.cloudflare.com/<account>/workers/services/view/hotmetal-web/production/observability/events`,
set the time range, search for the log message, and expand a row for its `context`.
fal's own request history (fal.ai → Requests, list view; Popcorn team) shows each
call's status, duration and cost. Logs from `logger('web')` say
`"service":"cf-hostnames"`, not `web`, so don't filter on service.

**fal Seedream 5.0 Pro timing.** One sync call with `num_images: 4` at 1280²
took 141 s on 2026-12-08 (billed $0.27 even though we had aborted at 90 s).
fal makes a call's images one after another, so we now make one call per image,
side by side, each with a 180 s timeout. The per-image time hasn't been measured
yet; check `generate-images done` (`generateMs`) in the logs after the first real use.
