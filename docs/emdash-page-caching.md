# EmDash blog page caching

Public pages of an EmDash tenant (`apps/emdash-blog`) are served from Cloudflare's
**Workers Cache**, which sits in front of each tenant Worker. A cache hit returns
the stored page without running the Worker, D1 or the DAL. Each Workers for
Platforms user Worker has its own cache, isolated from the dispatcher and from
other tenants.

## What is cached

| Route | Tags (purged by) | Notes |
| --- | --- | --- |
| `/` | `posts`, path | Not cached when branding fell back or the post read failed |
| `/posts` | `posts`, path | Same |
| `/tag/<tag>` | `posts`, path | Same. Tags live on the post, so any post edit purges `posts` and refreshes every tag page |
| `/<slug>` | the entry's ULID, path | Comments load in the browser, so new comments show at once |
| `/rss`, `/atom`, `/rss/full`, `/atom/full` | `posts`, path | Same fallback rule as `/`. A feed switched off in the blog's settings is never cached: the full-post feed answers 404, and an excerpt feed redirects to the full-post one (or 404s when both are off). Switching a feed changes the publication's `updatedAt`, so the site-version key moves and no cached copy outlives the change. |
| `/sitemap.xml` | `posts`, path | Not cached when the post read failed |
| `/robots.txt` | path | |

Every cached page is stored for **1 hour** (`max-age=3600`), then served stale for
up to a day while one background render refreshes it (`stale-while-revalidate`).

Everything else is **never cached**: the adapter marks any response without cache
intent `Cloudflare-CDN-Cache-Control: no-store`. That covers the EmDash admin and
REST API (`/_emdash/*`, also `private, no-store`), `/search`, `/api/comments`, 404s,
and any request EmDash renders for a signed-in user, a preview link or edit mode.

Code: `cachePublicPage()` in `apps/emdash-blog/src/lib/page-cache.ts`, called from
each page in `src/pages/`. The provider is `cacheCloudflare()` in
`astro.config.mjs`.

## How pages are refreshed

- **Content (EmDash).** Publishing, editing, unpublishing, deleting or scheduling a
  post purges the tags `posts` and the entry's id. Scheduled posts are published by
  the tenant's cron (`scheduled()` on `EmDashWorker`, the class entry in
  `src/worker.ts`), which purges the same way.
- **Publication settings (DAL).** Name, logo, accent, template and the comments
  switch live in the DAL, not EmDash, so no purge covers them. Instead
  `publications-web` sends the header `x-hotmetal-site-version:
  <publication.updatedAt>:<hostname>` with every request it forwards, and tenant
  responses `Vary` on it (`src/middleware.ts`). Saving the publication changes
  `updatedAt`, so the next visit gets a fresh render. The contract lives in
  `packages/shared/src/site-version.ts`.
- **Hostnames.** The Workers Cache key ignores the hostname, but pages embed it
  (canonical, feed and sitemap URLs). The hostname in the same header keeps the
  slug host and a custom domain in separate copies.
- **Purge failures.** Purges share the Free-tier rate limit and a failure is not
  reported, so the 1-hour `max-age` is the upper bound on staleness.

Known limit: `updatedAt` is in whole seconds. If two publication saves land in the
same second and a visitor renders a page between them, that page can keep the
first save's look until it expires (at most an hour).

## Safety rules

- **Never cache a fallback.** When the DAL is unreachable the tenant renders with
  default branding, and when EmDash's post read fails it renders an empty list
  (EmDash reports the error instead of throwing). Both renders are served but not
  stored (`live: false`), so an outage does not stay visible for an hour after it
  ends.
- **The cache flag ships with the bundle.** `apps/emdash-blog/wrangler.jsonc` has
  `"cache": { "enabled": true }`. `release-bundle` copies it from
  `dist/server/wrangler.json` into the release manifest (and the version
  fingerprint), and the provisioner sends it as `cache_options` when it uploads a
  tenant. Bundles released before this have no `cache` block and keep the cache
  off. This matters because a Worker with the cache on and no cache headers has
  every `200` GET cached for two hours.
- **No cookies on public pages.** A `Set-Cookie` response is never cached; EmDash
  only sets its D1 bookmark cookie for signed-in requests.

## Deploying

Deploy `publications-web` **before** releasing or rolling out a cache-enabled
bundle. Without the site-version header, every host of a tenant shares one cached
copy and branding edits stay hidden for up to an hour.

## Verifying on a tenant

After a canary rollout (see `docs/emdash-phase3-runbook.md`):

```bash
curl -sI https://<blog-host>/ | grep -i cf-cache-status   # MISS, then:
curl -sI https://<blog-host>/ | grep -i cf-cache-status   # HIT
```

Then publish or edit a post and confirm the next request is a `MISS` with the new
content, change the blog's accent in the dashboard and confirm the next page shows
it, and (once) confirm a post scheduled in EmDash appears on the home page after
the cron publishes it. `Cf-Cache-Status` missing entirely means the tenant was
uploaded without `cache_options` (an old bundle).

## Alternatives considered

- **Purge on publication save** instead of the version header: the DAL would need
  to call each tenant's purge, which EmDash only exposes on authenticated admin
  routes, and every host would still share one copy. The header needs no new
  endpoint and also solves the hostname problem.
- **Short `max-age` only, no tags:** simpler, but every publish would take up to the
  TTL to appear.
- **Caching `/search`:** results vary by query string, so junk queries could fill
  the cache; FTS queries are cheap enough to run every time.
