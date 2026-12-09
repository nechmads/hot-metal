# EmDash Phase 3 — Fleet provisioning runbook

> Operating guide for the **automated, per-publication EmDash fleet** (Workers for
> Platforms + a provisioning Workflow). For the architecture/rationale see
> `.agents/plans/emdash-fleet-implementation.md` (Phase 3) and
> `docs/emdash-integration-guide.md`. The single-instance manual path is
> `docs/emdash-instance-deploy.md` (Phase 2).

One publication == one dedicated EmDash tenant: its own Workers-for-Platforms
dispatch script + D1 + R2 + KV, served at `<slug>.hotmetalapp.com`. Creating an
EmDash publication auto-provisions it; deleting the publication tears it down.

## Services

| Service | Role |
| --- | --- |
| `services/provisioner` (`hotmetal-provisioner`) | Owns the CF-API calls, the `ProvisionWorkflow`, headless bootstrap, and `/api/provision\|status\|teardown`. Has the scoped `CF_API_TOKEN`. |
| `services/emdash-dispatch` (`hotmetal-emdash-dispatch`) | Tiny header-routed dispatcher (`x-tenant-script`). **Service-binding-only** (`workers_dev:false`) — the provisioner boots a fresh tenant through it via the `TENANT_INVOKER` binding (a dispatch-namespace binding can't be called from inside a Workflow step). |
| `apps/publications-web` | Owns the `*.hotmetalapp.com` wildcard; its middleware forwards `emdash`+`ready` publications to their tenant script via the `DISPATCHER` dispatch-namespace binding. Legacy SonicJS renders unchanged. |
| `apps/web` | Create handler resolves `cmsProvider` (`DEFAULT_CMS_PROVIDER=emdash` is live) → triggers provision; delete handler triggers deprovision. |

## Per-tenant resource naming

Derived from the publication id (lowercased) in `services/provisioner/src/tenant.ts`:

| Resource | Name |
| --- | --- |
| Dispatch script (namespace `hotmetal-emdash`) | `pub-<id>` |
| D1 | `emdash-tenant-<id>` |
| R2 | `emdash-media-<id>` |
| KV | `emdash-session-<id>` |
| Hostname | `<slug>.hotmetalapp.com` |

> ⚠️ The prod CF account hosts **non-Hot-Metal** resources. Never list-and-delete
> broadly — only touch resources explicitly named `pub-<id>` / `emdash-*-<id>` for
> a specific publication. (There is also an older April-2026 `emdash-site*` /
> `emdashplatform*` set that is **not** part of this fleet — leave it alone.)

## Deploy order (binding dependencies)

```
deploy:dispatch → deploy:provisioner → deploy:pub-web → deploy:web
```

`web → provisioner` (service binding) and `provisioner → emdash-dispatch` (service
binding), so each dependency must exist before its consumer. Root scripts use
`pnpm --filter X run deploy` (the bare `deploy` is shadowed by pnpm's built-in).

```bash
pnpm deploy:dispatch
pnpm deploy:provisioner
pnpm deploy:pub-web
pnpm deploy:web
```

**Page caching:** deploy `publications-web` *before* releasing or rolling out a
tenant bundle whose release manifest has a `cache` block (every bundle built since
Workers Cache was turned on). Cached tenant pages vary on the
`x-hotmetal-site-version` header that only the new `publications-web` sends;
without it every host of a tenant shares one cached copy, so a slug host could be
served a custom domain's canonical URLs and branding edits stay hidden for up to
an hour. See [emdash-page-caching.md](emdash-page-caching.md).

Run any pending DAL migration first: `pnpm dal:migrate:remote` (data-layer /
`hotmetal-writer-db`). Do **not** use `pnpm db:migrate:remote` — that also runs the
unrelated SonicJS CMS migrations.

## Secrets & vars

**Provisioner** (`wrangler secret put` from `services/provisioner`):

- `CF_API_TOKEN` — scoped CF API token (Workers Scripts:Edit, Workers for Platforms:Edit, D1:Edit, R2:Edit, SSL/Certificates:Edit). Account-scoped to the prod account + `hotmetalapp.com` zone. Also in `services/provisioner/.dev.vars` (gitignored) for local/scripts.
- `API_KEY` — authenticates web → provisioner `/api/*`.
- `TURNSTILE_SECRET_KEY` — injected into each tenant (`secret_text`) for comment-submit verification. **If unset, provisioning still succeeds but tenants get no comments** (the workflow logs a `component: 'provision-workflow'` warn; both Turnstile keys are injected together so the comment form is hidden rather than rendered-but-broken).
- `AXIOM_TOKEN` — optional structured-log ingest.

Provisioner **vars** (`wrangler.jsonc`): `TURNSTILE_SITE_KEY` (public; same key publications-web + emdash-blog use across `*.hotmetalapp.com`), `DISPATCH_NAMESPACE`, `PUBLICATIONS_BASE_DOMAIN`, `EMDASH_BUNDLE_VERSION`, etc.

**Web**: `PROVISIONER_API_KEY` (must equal the provisioner's `API_KEY`), `DEFAULT_CMS_PROVIDER=emdash`.

## Publish a tenant bundle release

The provisioner uploads a pre-built `apps/emdash-blog` bundle per tenant, read from
R2 (`hotmetal-emdash-bundles`, key prefix = `EMDASH_BUNDLE_VERSION`). Releases are
immutable and include the exact EmDash migration manifest emitted by the build.
After changing the blog app, build and publish an explicit version before deploying
provisioner configuration that selects it:

```bash
pnpm --filter @hotmetal/emdash-blog build
CLOUDFLARE_ACCOUNT_ID=<acct> pnpm --filter @hotmetal/provisioner release-bundle \
	--dist ../../apps/emdash-blog/dist --version auto
```

`release-bundle` rejects `current` and derives the immutable version from every
deployable byte plus its runtime metadata. It uploads modules/assets, uploads
`.emdash/migrations.json`, records its SHA-256 plus migration identity, and writes the
release manifest last. Record the version printed by the command and set
`EMDASH_BUNDLE_VERSION` to it. Do not deploy a provisioner that references a release
until that manifest exists in R2.

## Fleet bundle rollout (Phase 4)

Deploy an immutable shared bundle across **existing** tenants — e.g. after a blog
template, binding, plugin, or EmDash core change. It reconstructs each tenant's
bindings from `cms_instance_meta`, uploads the bundle, and invokes the tenant through
`TENANT_INVOKER`. EmDash applies pending forward migrations during that first request;
the provisioner records the new bundle/migration identity only after the worker boots.
It deliberately does **not** run bootstrap, so PATs are not rotated.

For a changed or previously unknown migration identity, create recovery points before
the rollout and provide their per-tenant references. Legacy tenants have no stored
identity and therefore require backup evidence on their first rollout through this
path. The references are opaque audit/recovery evidence; they are not credentials and
the provisioner does not create or validate the backups.

Before creating backups or changing a tenant, call `POST /api/fleet/upgrade/plan`
with the same target selector and release version. The read-only response lists each
tenant's current migration identity, whether backup evidence will be required, and
the exact D1 database and R2 bucket identifiers. It performs no Worker upload,
migration, or publication update.

`POST /api/fleet/upgrade` on the provisioner (same `API_KEY` bearer as the other
`/api/*` routes):

| Field | Type | Description |
| --- | --- | --- |
| `publicationIds` | `string[]` | 1–100 unique tenants to upgrade (**canary/batch**). Mutually exclusive with `all`. |
| `all` | `boolean` | Upgrade every `emdash`+`ready` tenant. Mutually exclusive with `publicationIds`. |
| `version` | `string` | Bundle release to deploy. Defaults to `EMDASH_BUNDLE_VERSION`; at most 128 chars from `[A-Za-z0-9._-]`. |
| `migrationBackups` | `Record<string, { d1: string; r2: string }>` | Required for every target whose stored EmDash version/fingerprint differs from the release. |

Response: `{ version, targeted, upgraded[], failed[], skipped[] }`. Per-tenant failures
are **reported, never abort the batch**. Status codes: `200` all-good / nothing-to-do,
`207` partial (some tenants failed — inspect `failed[]`), `502` every targeted tenant
failed, `400` bad target selection / unknown `version`.

- **Skipped** = a requested id that is not found, not `emdash`, or not `ready`.
- **Upgraded** = tenant booted after upload; entry includes `bootStatus` and
  `emdashVersion`.
- **Failed** = a `ready` tenant failed at `metadata`, `upload`, or
  `migration-health`. A failed health check does not update its metadata.

**Always release first, then canary, then all:**

```bash
# 1) Build + publish the immutable bundle (see above), then deploy the provisioner
#    configuration that selects it.
pnpm --filter @hotmetal/emdash-blog build
CLOUDFLARE_ACCOUNT_ID=<acct> pnpm --filter @hotmetal/provisioner release-bundle \
	--dist ../../apps/emdash-blog/dist --version auto

# 2) Inspect every ready EmDash tenant and choose one canary. Fix any failed[]
#    metadata entries before continuing.
curl -X POST "$PROVISIONER_URL/api/fleet/upgrade/plan" \
  -H "Authorization: Bearer $PROVISIONER_API_KEY" -H 'Content-Type: application/json' \
  -d '{"all":true,"version":"emdash-1.7.0-hotmetal.8650f6a76456"}'

# 3) If required by the plan, create D1/R2 recovery points for the canary and
#    include both references in the mutating request.
curl -X POST "$PROVISIONER_URL/api/fleet/upgrade" \
  -H "Authorization: Bearer $PROVISIONER_API_KEY" -H 'Content-Type: application/json' \
  -d '{
    "publicationIds": ["<publication-id>"],
    "version": "emdash-1.7.0-hotmetal.8650f6a76456",
    "migrationBackups": {
      "<publication-id>": {
        "d1": "time-travel:<timestamp-or-bookmark>",
        "r2": "copy:r2://<backup-bucket>/<backup-prefix>"
      }
    }
  }'

# 4) Verify the canary admin, REST API, and public site (for a cache-enabled
#    release also the checks in docs/emdash-page-caching.md). Then repeat in bounded
#    publicationIds batches; include every batch member's own recovery references.
curl -X POST "$PROVISIONER_URL/api/fleet/upgrade" \
  -H "Authorization: Bearer $PROVISIONER_API_KEY" -H 'Content-Type: application/json' \
  -d @upgrade-batch.json
```

### Failure and rollback

An `upload` failure leaves the previous script in place unless Cloudflare accepted a
partial update. A `migration-health` failure is more sensitive: the new Worker may be
live and its first request may already have changed D1, but metadata intentionally
still names the previous release. Stop the rollout and inspect that tenant.

If rollback is required, deploy the previous immutable Worker artifact and restore
the matching pre-migration D1 recovery point. Restore the R2 snapshot as well if media
state changed. Do not delete or edit EmDash migration-history rows and do not invent a
down migration; EmDash migrations are forward-only.

> **Rollout authentication.** The provisioner's `API_KEY` must match
> `PROVISIONER_API_KEY` on `apps/web`. Deployed Worker secrets are write-only;
> an operator must obtain the existing value through the deployment environment's
> secret source. Do not assume a fresh worktree contains it, print it, or commit
> it. If rotation is needed, rotate both workers together. Building and publishing
> a release use `CF_API_TOKEN`; calling the fleet endpoints additionally needs
> `API_KEY`.

> **Scale note.** The batch is sequential and synchronous (matches `/api/teardown`).
> That is fine up to a few dozen tenants; the per-request CPU/subrequest budget — each
> tenant is one multi-part dispatch-script upload — becomes the limit past ~100. Until
> then, bounded `publicationIds` batches are the safeguard and make per-tenant backup
> evidence manageable. Move the rollout to a Workflow before relying on `all:true` at
> that scale.

## Lifecycle

- **Create** → `apps/web` creates the publication as `provisioning` and calls the provisioner, which runs `ProvisionWorkflow`: create D1/R2/KV → upload script (with per-tenant bindings + Turnstile keys) → trigger first-boot migrate (via `TENANT_INVOKER`) → bootstrap (seed admin + mint `ec_pat_`) → store credentials → mark `ready`. Idempotent by name, so a `retry` re-runs cleanly.
- **Retry** a failed/stuck provision: `POST /api/publications/:id/provision` (web) or `POST /api/provision` with `triggeredBy:'retry'`. Re-uploads the script — this is also how you **back-fill** existing tenants after a bundle or binding change (e.g. the Turnstile-keys fix; the live `super-emdash` instance needs one re-provision to enable comments).
- **Delete** → `apps/web` (and the agents API) call the provisioner `/api/teardown` with `force:true` **before** `deletePublication`, so the instance meta is still available. On teardown failure the delete is refused (502) and stays retryable — the publication record is never orphaned from its infra.
- **Teardown** (`/api/teardown`): deletes script + R2 + D1 + KV. Resolves resources from `cms_instance_meta`, or derives them from the publication id/slug when meta is absent (a provision that failed before persisting meta still gets cleaned). Already-gone (404) resources count as success; any real failure is **reported** in the `failed[]` array (provisioner `component: 'teardown'` logs carry the full structured payload) and keeps the instance meta for retry. Requires `force:true` to tear down a `ready` or `provisioning` instance.

### Reaching a tenant from our own Workers — use the binding, not the hostname

`<slug>.hotmetalapp.com` is a hostname on our **own zone**. A Worker's subrequest
to its own zone does not re-enter the Worker route that serves it: it goes looking
for an origin server, finds none (this zone is served entirely by Workers), and
times out with a **522**. External requests are fine, because they enter through
the edge and hit the route normally.

So a Worker that needs to *write* to a tenant must dispatch to the tenant script
through the `hotmetal-emdash` dispatch namespace. `apps/web` and
`services/publisher` bind it as `EMDASH_DISPATCHER`; `publications-web` already
bound the same namespace to serve tenant pages, which is why reading always
worked while writing never did. `getCmsClient` picks the transport: dispatch when
the publication's `cms_instance_meta` carries a `scriptName` (every fleet tenant
does), otherwise a plain fetch of `cms_base_url` — which is what local
development and any non-fleet instance use.

The provisioner hit this first and worked around it with `emdash-dispatch`; that
relay exists only because a **Workflow step** cannot call a dispatch-namespace
binding. Ordinary Workers bind the namespace directly and need no relay.

### The tenant token must stay role ADMIN (or at least EDITOR)

`buildBootstrapStatements` seeds the tenant's `ec_pat_` at role 50 (ADMIN) with
`content:read/write` + `media:read/write` (`services/provisioner/src/bootstrap.ts`).
That role, not the scopes, is what lets the write path set a publish date:
EmDash's publish route rejects a `{ publishedAt }` body without
`content:publish_any`, which is EDITOR (40) and above.

`EmdashCmsClient.publishEntry` now sends `publishedAt` whenever the caller
supplies one, and the writer-agent publish path always does — so a fleet token
minted below EDITOR would 403 the **entire publish**, not merely lose the
backdate. If the token's privileges are ever narrowed, either keep role >= 40 or
make the publish call retry without the field on a 403.

### Known limitation — non-empty R2 buckets

R2 requires a bucket to be **empty** before deletion, and there is no account-REST
endpoint to empty it (only the Workers binding / S3 API / dashboard). In this fleet
the per-tenant `MEDIA` bucket is normally empty (Hot Metal's generated images live
in the shared `hotmetal-cms-bucket`, not per-tenant `MEDIA`), so the delete
succeeds. If a tenant uploaded media via the EmDash admin, the bucket delete fails
and surfaces in the teardown `failed[]` log — empty the bucket (R2 dashboard →
bucket → Settings → Empty, or the S3 API) and re-run the delete/teardown.

## Manual cleanup of stray resources

To inventory: list D1/R2/KV (filter for `emdash`/`pub-` names) and the dispatch
scripts:

```bash
curl -s -H "Authorization: Bearer $CF_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/accounts/$ACCT/workers/dispatch/namespaces/hotmetal-emdash/scripts"
```

Delete only resources you can match to a specific dead publication id (script
`pub-<id>` + `emdash-tenant/media/session-<id>`). Re-confirm the live instance(s)
survive afterward.


## October 2026 upgrade checks

In October the tenant app pinned EmDash 1.3.1 (now 1.7.0; see `docs/dependency-upgrades.md`). Before changing a tenant,
inspect the exact build manifest with the installed CLI:

```bash
# From apps/emdash-blog. Credentials come from CLOUDFLARE_API_TOKEN.
pnpm exec emdash migrate --status --json --d1 <tenant-database-uuid> \
  --account-id <account-id>
```

Fail the rollout if the report names an unexpected target or unknown applied
migrations. Back up each target's D1 and R2 first. For migrations that exceed
Workers request limits, apply them with the same installed CLI and build manifest
before deploying, supplying the reviewed `--expected-target-fingerprint` for a
noninteractive apply. Recheck with `--check`; do not substitute a global CLI or
another build's migration manifest. Small pending migrations can still use the
fleet endpoint's boot-and-verify path. See [EmDash's current migration guide](https://docs.emdashcms.com/deployment/core-migrations/).

The September 29 upgrade to 1.0.1 was deployed: the production inventory on
October 29 found five ready tenants already on that release. Its PR's original
pre-deployment note is not evidence of current production state.


### Recovery points for databases with FTS5

D1 SQL export rejects databases containing virtual tables, including EmDash's
FTS5 search indexes. Use `wrangler d1 time-travel info <database-id> --json` to
capture a recovery bookmark before migration. Record it with the exact database
ID and prior immutable bundle; Time Travel recovery remains subject to the
account's retention window. Never drop search tables to make an export work.
For R2, copy every object and preserve an inventory; an empty bucket can be
represented by a verified empty-inventory manifest in the private backup bucket.


### Large assets and Worker memory

The October 2026 release exposed an `exceededMemory` failure while uploading
the 8.6 MiB admin asset. Keep base64 conversion native (`node:buffer`); a
per-byte JavaScript string can consume far more memory than the raw asset.
An upload can become live before a failed request records metadata: inspect the
actual schema and tenant health, then retry the same immutable release with the
original recovery references. Do not rerun bootstrap or rotate tokens to repair
a rollout. Use single-tenant requests when investigating resource limits.


### Recover an interrupted runtime migration

An exhausted or cancelled provisioner invocation can leave an EmDash runtime
migration lock behind. A later upload may succeed while the health check returns
503. Read `emdash migrate --status --json` with the exact tenant database and
paired build manifest. Confirm the prior invocation has stopped and that the lock
and known-applied set are stable. On an `auto` site, use EmDash's atomic
`--take-over-lock <reported-id> --expected-target-fingerprint <reviewed-fingerprint>`
to apply the remaining forward migrations without a free-lock race. Then run
`--check`, retry the same immutable fleet release, and recheck content and token
hashes. Do not delete migration rows or rerun bootstrap. The October 29 recovery
applied only `091_redirect_artifacts` on the affected tenant.
