---
title: "Images inside the article: Nano Banana 3, per-image quota, the partner's tool and its gate"
kind: "fact"
status: "active"
visibility: "shared"
applies_to:
  - "apps/web/src/lib/fal-images.ts"
  - "apps/web/src/lib/story-images.ts"
  - "apps/web/src/tools/image-tools.ts"
  - "apps/web/src/tools/draft-management.ts"
  - "apps/web/src/agent/image-quota.ts"
  - "services/data-layer/migrations/0027_writer_images.sql"
tags:
  - "images"
  - "fal"
  - "writer-agent"
  - "quota"
created_at: "2026-12-09"
updated_at: "2026-12-09"
created_by: "claude"
verified_at: "2026-12-09"
supersedes: []
superseded_by: null
---

- **Model.** Article images use Google Nano Banana 3 on fal
  (`google/nano-banana-3`, sync `https://fal.run/google/nano-banana-3`):
  `aspect_ratio`, `resolution: '1K'`, `output_format: 'webp'`, `num_images: 1`.
  It refuses by answering with `description` text and **no image** (we treat
  that as 422 and it still counts). Covers stay on Seedream 5.0 Pro.
  Verified live on 2026-12-09 (local stack, real fal key): 1K at 16:9 is
  1344×756, about 13–19 s per image; labels came out accurate. PNG was
  0.5–1.1 MB, WebP 76 KB for the same kind of diagram with no visible loss,
  so we ask for WebP.
- **Quota counts images**, not requests: tier `imagesPerDay` (40/120/400).
  `ImageQuota.take(day, limit, n)` grants up to what is left (`granted`);
  each image fal turned down with a 4xx is given back.
- **The partner's `generate_image`** is only in the tool set and prompt when
  `WriterAgent.imagesAllowed()` says so (`FAL_API_KEY` set and the blog's
  `writer_images_enabled`, default 1; no blog = allowed). Tool sets are built
  per chat turn / Autopilot run, so a closure caps attempts at 4 / 3.
  Autopilot is told to save text first (9-minute abort).
  When the blog turns it off, the chat prompt says so (`IMAGES_OFF_NOTE`);
  without that the partner called the missing tool a glitch and offered to retry.
- **`save_draft` refuses a version that drops an image** unless its URL is in
  `removedImages` (`lib/draft-images.ts` parses the editor's escaped Markdown).
- **Deploy order:** apply migration 0027 before deploying data-layer and web;
  if the column is missing `mapRow` reads it as false (images silently off).
- **Vitest pitfall:** `beforeEach(() => mock.mockReset())` returns the mock,
  and Vitest runs a function returned from `beforeEach` as teardown, so a
  throwing mock fails the test after it passed. Use a block body.

## Evidence

- `apps/web/test/image-tools.spec.ts`, `draft-images.spec.ts`,
  `images-http.spec.ts`, `image-quota.spec.ts`, `fal-images.spec.ts`.
- `docs/dashboard-v2.md` ("Images in the article", "The partner's images").
