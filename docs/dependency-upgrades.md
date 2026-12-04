# Dependency baseline and upgrades

Last updated: 2026-12-04.

## EmDash 1.7.0 (December 2026)

EmDash moved from 1.3.1 to 1.7.0:

- `emdash`, `@emdash-cms/cloudflare` and `@emdash-cms/auth`: 1.7.0, exact.
- `@emdash-cms/plugin-forms`: 0.2.15.
- `@emdash-cms/plugin-webhook-notifier`: 0.2.4.
- Tenant release: `emdash-1.7.0-hotmetal.8650f6a76456`, the provisioner's new
  default.

Existing blogs stay on their previous release until a fleet upgrade is run.
"Production rollout" below records what was actually deployed.

### What changed for us

- **No source changes.** EmDash still exports the object-style default worker
  that `apps/emdash-blog/src/worker.ts` re-exports. The `EmDashWorker` class
  is only needed for Workers Cache purges from Cron Triggers, which the
  dispatch tenants don't use. Co-editing (1.5) stays off, so the tenant needs
  no `EmDashRoom` Durable Object.
- **No REST API changes we rely on.** These still work:
  - create as draft, then publish with `publishedAt`;
  - PUT stages a draft revision;
  - unpublish;
  - cursor lists;
  - slug lookups.

  The real-HTTP client scripts pass against a local 1.7.0 tenant: the
  integration script passes every check, and the update-path script passes 16
  of 16. Behaviour changes that apply:
  - The public comment endpoints now return 404 for drafts and trashed
    entries.
  - `comment:beforeCreate` may only rewrite author name, email, body and
    metadata.
- **Eight core migrations**, `092_plugin_kv_options` through
  `099_editorial_comments`. All are applied automatically on the first request
  after the fleet upload.
- **Migration 095 needs no maintenance window here.** EmDash asks for one when
  a site has plugin-storage unique indexes: older code can recreate the
  constraints that `095_plugin_storage_unique_scope` replaces. The forms plugin
  declares `uniqueIndexes: ["slug"]`, but those indexes are created lazily, on
  the first plugin write. Before the rollout, each tenant was checked:
  - none had a unique index on `_plugin_storage`;
  - none had any plugin-storage rows.

  Before any future rollout that still has 095 pending, recheck each tenant.
  This must return no rows; EmDash's own non-unique `idx_plugin_storage_list`
  does not count:

  ```sql
  SELECT name, sql FROM sqlite_master
  WHERE type = 'index' AND tbl_name = '_plugin_storage'
    AND sql LIKE 'CREATE UNIQUE INDEX%';
  ```

  If it returns a row, follow EmDash's maintenance-window steps for
  `095_plugin_storage_unique_scope`.

- **Migration 092** copies sandboxed-plugin KV values. That only matters when a
  plugin ID moves between `plugins` and `sandboxed`. Ours don't move: forms is
  in-process and webhook-notifier is sandboxed.
- **Tiptap override removed.** EmDash 1.7.0's admin pins every Tiptap package
  to exactly 3.32.0, including `@tiptap/core` and `@tiptap/pm`, and its
  extensions declare exact peers on that core. The root override from the December refresh forced core, pm and extensions
  to 3.35.1, which would have rebuilt the admin against a core it does not
  allow. Without the override:
  - the EmDash admin resolves to 3.32.0 throughout (except EmDash's own
    `code-block-lowlight` pin of 3.20.0);
  - `apps/web` resolves to 3.35.1 throughout.

  No package mixes the two lines. They are separate bundles, so two versions
  are expected.

  **Watch out:** `.npmrc` sets `shamefully-hoist=true`, and the hoisted root
  copy of `@tiptap/core` and `@tiptap/pm` is now 3.32.0. `apps/web` must
  declare every Tiptap package it imports (for example `@tiptap/core` or
  `@tiptap/pm/state`). An undeclared import would silently resolve to the
  admin's 3.32.0 and load two editor cores at runtime. Neither typecheck nor
  build catches that.
- **kumo:** the only `@cloudflare/kumo@2.19.1` copy belongs to the 0.22 test
  fixture. Production uses 2.19.0, which the 1.7.0 admin and the forms plugin
  both pin.

### Verification

- Typecheck in 16 workspaces and build in 14, all clean.
- Tests:
  - shared: 9
  - provisioner: 29, including the bootstrap contract tests now pinned to 1.7.0
    and the 0.22 → 1.7.0 upgrade path, which ends at `099_editorial_comments`
  - publisher: 25
  - content-scout: 2
  - web: 341
- Local tenant at 1.7.0:
  - home, an article, `/posts`, `/rss`, `/atom`, the sitemap, robots and 404
    all render;
  - the admin sign-in screen hydrates with no console errors.

  The editor itself needs a passkey and was not opened.
- Before the rollout, `emdash migrate --status` on all six live tenant
  databases reported exactly `092`–`099` pending, no unknown applied
  migrations, and no held lock.

### Production rollout — December 4, 2026

- **Provisioner Worker** `hotmetal-provisioner` version
  `6cafd18b-5fb1-47b7-bdba-9100ef65de17` was deployed from this branch. New
  blogs get the 1.7.0 release.
- **Canary:** `test-publication`, upgraded alone and checked before the rest.
- **Batch:** `top-10-lists`, `froggyads-insights`, `adi-substack-trialrun`,
  `machine-learning-engineer-salary-in-2026` and `workingdraft`, in one
  `publicationIds` request.
- **Result:** all six booted with status 200 and EmDash 1.7.0. The fleet plan
  now reports every tenant `alreadyOnTarget` at
  `emdash-1.7.0-hotmetal.8650f6a76456`.
- **Recovery points:** for each tenant, a D1 Time Travel bookmark plus a
  verified empty R2 inventory (every media bucket was empty). They are in the
  private `hotmetal-emdash-backups` bucket under
  `fleet-upgrades/2026-12-04T20-37-16Z/<publication-id>/r2-manifest.json`, each
  with the previous release `emdash-1.3.1-hotmetal.1256e6e3111d`.

Checks after the upgrade, on every tenant:

- `emdash migrate --status`: 98 applied, ending at `099_editorial_comments`;
  nothing pending and no unknown migrations.
- Hashes of every `ec_posts` row (id, slug, status, dates, live revision) and
  every API token row are identical to the pre-upgrade baseline.
- No unique index on `_plugin_storage`, so 095 had nothing to repair.
- These routes return their usual status codes: home, `/posts`, `/rss`,
  `/atom`, the sitemap, robots, the admin login and a 404.

Working Draft, the only blog with published posts, also had its home page and
all 11 articles compared before and after the upgrade: the visible text is
identical. Its comments API answers and the comment form still carries the
Turnstile site key.

A real browser (Chrome) loaded an article and the admin sign-in on Working
Draft and on the canary with no console errors from the site. The admin editor
and an actual comment submission were not exercised: the editor needs a
passkey, and a test comment would publish on a live blog.

`apps/web`, the publisher and the other services were **not** redeployed. They
still run the code deployed on October 29 and reach the tenants through the
EmDash REST API. Both client scripts pass against a 1.7.0 tenant (see above),
so they are unaffected.

## December 2026 refresh

Every direct dependency was moved to the newest npm release available on
December 4, within its current major version, except for the holds below. The
lockfile was then regenerated from scratch, so every transitive dependency also
resolves to the newest version its declared range allows. The changes include:

- Cloudflare Agents 0.31.0 → 0.35.0 and ai-chat 0.12.2 → 0.12.4.
- AI SDK 7.0.156 → 7.1.0 (Anthropic provider 4.0.114).
- `@cloudflare/workers-oauth-provider` 1.2.4 → 1.4.0 and
  `@modelcontextprotocol/server` 2.3.1 → 2.4.0.
- Wrangler 4.155.0 → 4.171.0 and the Cloudflare Vite plugin 1.66.0 → 1.72.1.
- `@cloudflare/vitest-plugin` 1.4 → 1.10; miniflare beta 5.20261201.0.
- Astro 7.4.14, Vite 8.4.1, Vitest 5.1.2, Clerk React 6.20.1 / UI 1.47.2.
- Tiptap 3.35.1 in `apps/web`. (This refresh also forced it onto the EmDash
  1.3.1 admin with a root override. The EmDash 1.7.0 upgrade above removed that
  override.)

No source changes were needed. The release notes were checked against what
Hot Metal uses:

- **Agents 0.32–0.35.** The breaking changes are in parts we don't import:
  Skills, the Pi and AiSdk harnesses, and experimental tasks. Behaviour changes
  that do apply:
  - A failed request now returns a generic 500 (or a 1011 WebSocket close)
    without the error text.
  - The handshake timeout for `useAgent` grew from 4 to 15 seconds.
  - Cancelled queue items no longer re-run.
- **OAuth provider 1.4.** For clients identified by a Client ID Metadata
  Document, earlier grants are no longer revoked by default. Hot Metal already
  passes `revokeExistingGrants: false` (`apps/web/src/mcp/runtime.ts`), so
  nothing changes for us.
- **MCP server 2.4.** It changes `outputSchema` wrapping and number-typed
  `x-mcp-header` parameters. Our MCP tools declare neither.

### Still held (deliberately)

- **EmDash** was held here and upgraded separately; see "EmDash 1.7.0" above.
  `emdash-legacy-0-22` remains a test fixture.
- **SonicJS stays on 2.19.** Decided 2026-12-04: no upgrade to 3.x and no
  migration for now. 19 production blogs run on it.
- **TypeScript stays on 6.0.3 in the four Astro apps.** `@astrojs/check`
  0.9.12 (the latest) only accepts TypeScript 5 or 6. Everything else uses
  7.0.2.
- **Legend State stays on 3.0.0-beta.48.** npm's `latest` tag is 2.x, a
  downgrade. The new `3.0.0-next.x` line (from 2026-11-16) is a separate
  pre-release channel and was not adopted.
- **miniflare uses the `beta` dist-tag.** Its `latest` tag (4.x) is older than
  the 5.x line in use.

Remaining peer warnings are the known ones: SonicJS 2's Drizzle and
workers-types ranges, and Babel 8 for the Agents decorator tooling.

**Lockfile gotcha.** `pnpm update --depth Infinity` did not move the Tiptap
extensions inside `@emdash-cms/admin` off 3.32.1. That left the editor mixing a
3.35.1 core with extensions that require exactly 3.32.1. Deleting
`pnpm-lock.yaml` alone was not enough either: pnpm reuses the copy of the
lockfile it keeps at `node_modules/.pnpm/lock.yaml`. Delete both, then run
`pnpm install`. Afterwards, check the Tiptap versions. Since EmDash 1.7.0 the
expected lines are:

- 3.32.0 for the EmDash admin;
- 3.35.1 for `apps/web`;
- EmDash's pinned exceptions: `extension-code-block-lowlight` 3.20.0, and
  `y-tiptap` 3.2.0 (3.3.1 for the 0.22 test fixture).

No snapshot should depend on both 3.32.0 and 3.35.1 (the second command must
print 0):

```bash
grep -oE "^  '?@tiptap/[a-z-]+@[0-9][^(':]*" pnpm-lock.yaml | awk -F@ '{print $3}' | sort | uniq -c
grep -cE "@tiptap/[a-z-]+@3\.32\.0[^ ]*@tiptap/core@3\.35|@tiptap/[a-z-]+@3\.35\.1[^ ]*@tiptap/core@3\.32" pnpm-lock.yaml
```

### Verification (2026-12-04)

The baseline (before the update) and the result were checked the same way:

- Typecheck in 16 workspaces and build in 14, all clean.
- Tests:
  - shared: 9
  - provisioner: 29
  - publisher: 25
  - content-scout: 2
  - web: 341, across 22 files, including the real-Workerd MCP OAuth and
    writer-conversation suites.
- `dev:stack` boots with all auxiliary Workers.
  - `/health` answers 200; the API returns 401 without a token.
  - The SPA and the sign-in page render with no console errors (only Clerk's
    development-key warning).
- Not exercised: a signed-in writing session against the real model, and the
  EmDash integration scripts (EmDash did not change).

On Node 25 there are no prebuilt `better-sqlite3` binaries, and
`pnpm rebuild --pending` can leave them unbuilt without failing. If the
provisioner tests fail with "Could not locate the bindings file", run
`node-gyp rebuild --release` (from `node_modules/.bin`) inside each
`node_modules/.pnpm/better-sqlite3@*/node_modules/better-sqlite3` folder.

## October 2026 baseline

The upgrade targets the npm versions available on October 29: EmDash 1.3.1,
Astro 7.4.4, Wrangler 4.155.0, Cloudflare Agents 0.31.0, ai-chat 0.12.2,
AI SDK 7.0.156, Anthropic provider 4.0.91, React 19.3.1, React Router 8.5.1,
Vite 8.3.5, and Vitest 5.0.5. Other direct dependencies and compatible transitive
ranges were refreshed in the same lockfile.

Compatibility choices:

- **SonicJS 2.19 stays.** SonicJS 3 changes the CMS data model and authentication.
  Existing SonicJS blogs need a separate migration, explicitly excluded here.
- **Astro uses TypeScript 6.0.3.** The current `astro check` rejects TypeScript 7.0.
  All other TypeScript workspaces use 7.0.2. Do not remove type checking merely to
  claim every workspace uses the same compiler.
- **Legend State stays on its existing v3 beta line**, updated to beta.48. Its
  npm `latest` tag points to v2 and would downgrade the application.
- **EmDash packages stay exactly pinned**, including the provisioner's auth and
  schema-test dependencies. `emdash-legacy-0-22` is a deliberate test fixture,
  not a production dependency to update.
- React/React DOM overrides keep one runtime across source-consumed workspaces.
  Tiptap core, PM, and extensions are aligned at 3.32.1 to avoid an editor built
  against a newer core API resolving an older peer.

The retained SonicJS 2 package reports older Drizzle/Workers type peer ranges.
Agents 0.31 also reports Babel 7/8 peer warnings in its decorator tooling.
Workspace builds and checks pass; these upstream peer declarations are not a
reason to force unrelated core-CMS migrations or global Babel overrides.

## Required source adaptations

- AI SDK 7 instructions, lifecycle callbacks, stop conditions, stateless UI
  streaming, and provider v4 usage middleware replace their v6 forms.
- Clerk Core 3 uses `@clerk/react`, `@clerk/ui/themes`, and `Show` for signed-in
  conditions. Its new offline token error must not sign a user out.
- Svix 2 signature verification returns no payload. Parse and validate the raw
  JSON after successful verification; reject unsigned or tampered requests.
- Cloudflare's Vitest integration is now `@cloudflare/vitest-plugin`, including
  test TypeScript entries. Scout tests stub unused external service bindings.
- Astro 7.4.4 adapts its workerd render stream upstream; the Astro 6.4.6 pnpm
  patch is removed. Keep real article and 404 probes: a successful home page or
  production build alone does not prove sanitizer-dependent routes work.
- Preact 11 components use explicit Preact JSX settings.

## Verification

```bash
pnpm install --frozen-lockfile
pnpm -r typecheck
pnpm -r build
pnpm --filter @hotmetal/shared test
pnpm --filter @hotmetal/provisioner test
pnpm --filter @hotmetal/publisher exec vitest run
pnpm --filter @hotmetal/content-scout exec vitest run
```

For a machine without a supported prebuilt native SQLite binary, install/link
with `pnpm install --ignore-scripts`, then run `pnpm rebuild --pending`. The root
`node-gyp` development dependency supplies the compiler driver; system C/C++
build tools and Python are still required. Do not leave required native modules
unbuilt.

The shared tests exercise AI structured output, successful/failed tool
continuation, aggregate usage, streaming, persisted message replay, and signed
Clerk webhooks. Provisioner contracts cover fresh EmDash 1.3.1 schemas and the
legacy 0.22 upgrade path. Against a disposable local instance, also run
`scripts/emdash-integration-test.ts` and `scripts/emdash-update-path-test.ts`.
Neither script should target production.

Several other workspaces have test script stubs but no test files. Running all
scripts with an extra `--run` also duplicates that flag for existing run-mode
scripts under Vitest 5. Use the targeted commands above; do not count empty
suites as executed coverage.

Before a tenant rollout, follow [the fleet runbook](emdash-phase3-runbook.md):
inspect exact migration targets, capture D1/R2 recovery points, publish one
immutable bundle with its matching manifest, canary one tenant, and verify admin,
content API, public pages, article bodies, feeds, and browser script MIME types.
New publications must select the same released bundle through the provisioner.

## Primary references

- [EmDash updates](https://docs.emdashcms.com/deployment/updating/)
- [EmDash core migrations](https://docs.emdashcms.com/deployment/core-migrations/)
- [AI SDK 7 migration](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0)
- [Clerk Core 3 migration](https://clerk.com/docs/guides/development/upgrading/upgrade-guides/core-3)
- [Cloudflare Vitest migration](https://developers.cloudflare.com/workers/testing/vitest-integration/migration-guides/migrate-to-vitest-plugin/)
- [Preact 11 TypeScript](https://preactjs.com/guide/v11/typescript/)


## Large-asset rollout failure found during this upgrade

The 1.3.1 admin includes an 8.6 MiB static asset. The provisioner's previous
base64 encoder concatenated one character per byte while the complete release
was resident. The live canary sequence exposed `exceededMemory` failures.
Cloudflare's upload API requires base64, so the encoder now uses a zero-copy
`node:buffer` view and native base64 conversion. A 16 MiB upload contract test
checks the exact binary payload, view offsets, MIME type, and completion JWT.
Keep per-tenant rollout batches and stop on resource errors; never infer
completion from a changed public page while metadata still names the old release.


## Production release — October 29, 2026

Tenant release: `emdash-1.3.1-hotmetal.1256e6e3111d`. Provisioner Worker version:
`868213c2-3bad-4016-83fe-9001bef7fc6e`. The provisioner's default selects this same
immutable release for new blogs.

Upgraded and checked: `test-publication` (canary),
`machine-learning-engineer-salary-in-2026`, `adi-substack-trialrun`, `workingdraft`,
and `super-emdash`. Post contents and API-token hashes match the pre-upgrade
baselines. Home, archive, feeds, sitemap, admin, 404, and existing article routes
were checked. A real browser verified the hydrated admin sign-in screen and a
Working Draft article without console warnings/errors.

Recovery evidence is in the existing private `hotmetal-emdash-backups` bucket,
under `fleet-upgrades/2026-10-29T12-22-00Z/<publication-id>/r2-manifest.json`; each
manifest records the exact D1 Time Travel bookmark and prior release. All five
tenant media buckets were empty at capture.

Validation includes the workspace build/typecheck, 65 targeted tests, both
real-HTTP CMS integration scripts, and two small live Anthropic checks for
generation and streaming using the existing analyzer model. The rollout also
required the native base64 memory fix above and the official lock-takeover
recovery for one interrupted tenant migration.

The initial rollout deployed the provisioner and five tenant workers. The
remaining application and service updates were deployed after PR #51 merged,
as recorded below.


## Full application deployment — October 29, 2026

PR #51 merged as `12e69bcafd12c453dafa3717154361b7d494b65a`. All existing
production Workers below were verified through the Cloudflare API at 100%
traffic. The five EmDash tenants continue to use the immutable release above.

| Worker | Active version |
| --- | --- |
| `hotmetal-cms-admin` | `871d59cf-6d51-45c2-ac6a-db9eed810849` |
| `hotmetal-data-layer` | `551aeb68-b11b-4adb-bd98-139928d0d0f7` |
| `hotmetal-notifications` | `0c56ee1c-c1dd-410d-b85a-ff6278c3a792` |
| `hotmetal-emdash-dispatch` | `b236db9f-9bc8-4703-ad80-7f0c7d02827d` |
| `hotmetal-content-analyzer` | `90b5e3d4-6103-4cb5-b9ef-767b81f3838b` |
| `hotmetal-publisher` | `71f0ab9f-1830-4455-a395-f76fe1da9324` |
| `hotmetal-content-scout` | `6f5049a2-5ed7-40aa-9991-05901b3575d4` |
| `hotmetal-publications-web` | `e3ebbb7a-fe85-4614-b94e-f285f41d0254` |
| `hotmetal-web` | `ab2275e9-76fb-4988-9c37-4790d99a6739` |
| `hotmetal-docs` | `932129ab-a2b2-4ac0-a00a-42177531b244` |
| `hotmetal-provisioner` | `868213c2-3bad-4016-83fe-9001bef7fc6e` |

The dashboard serves the newly built client bundle with the production Clerk,
Paddle, and analytics configuration. All 24 HTTP smoke checks passed, including
service health, expected API authentication failures, unsigned webhook rejection,
legacy article/404 rendering, and docs. A real browser verified the Clerk sign-in
screen, a legacy article, and the documentation site without console warnings or
errors. These checks do not exercise an authenticated writing or payment flow.

A deployment smoke check exposed missing specific routes for the analyzer and
notifications hosts. The publication wildcard was returning blog 404 pages for
those hosts, even though both custom domains existed. Their Wrangler configs now
include explicit `content-analyzer.hotmetalapp.com/*` and
`notifications.hotmetalapp.com/*` routes, matching the existing production route
pattern for other services. Both services passed typechecks and deployment
dry-run builds; the original public health probes now return their own JSON.
See [Cloudflare route precedence](https://developers.cloudflare.com/workers/configuration/routing/routes/).

No additional migration is required for the current blogs. Fresh EmDash CLI
checks on all five databases report no pending/unknown migrations or retained
locks; post and API-token hashes still match their pre-upgrade baselines. The
shared data-layer database also has no pending migrations. Legacy SonicJS blogs
remain on 2.19.0 and are not converted to EmDash by this package upgrade.
