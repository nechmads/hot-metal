import type { APIContext } from 'astro';

/** The dispatcher's site-version header; responses vary on it (see `src/middleware.ts`). */
export { SITE_VERSION_HEADER } from '@hotmetal/shared';

/** How long a cached page is served before it re-renders (seconds). */
export const PAGE_MAX_AGE = 3600;
/** How long a stale copy may be served while a background re-render runs. */
export const PAGE_SWR = 86_400;

/**
 * Collection tag EmDash purges whenever any `posts` entry is created, edited,
 * published or removed. Pages that list posts carry it so a publish refreshes them.
 */
export const POSTS_TAG = 'posts';

type PageCache = APIContext['cache'];
type CacheHint = { tags?: string[] };

/**
 * Opt a public page into the tenant's Workers Cache.
 *
 * `maxAge` bounds staleness when a purge fails: Workers Cache purges share the
 * Free-tier rate limit and the provider does not surface a failed purge. Pass
 * every EmDash `cacheHint` the page rendered from, so editing that entry purges it.
 *
 * Pass `live: false` for a page not rendered from live data: branding that fell
 * back to the defaults (DAL unreachable) or a post listing whose read failed.
 * Caching those would serve the fallback or an empty blog for up to `maxAge`
 * after the outage ends.
 */
export function cachePublicPage(
  cache: PageCache | undefined,
  { live, hints = [], tags = [] }: { live: boolean; hints?: Array<CacheHint | undefined>; tags?: string[] },
): void {
  if (!cache?.enabled) return;
  if (!live) {
    cache.set(false);
    return;
  }
  cache.set({ maxAge: PAGE_MAX_AGE, swr: PAGE_SWR, tags });
  for (const hint of hints) {
    if (hint) cache.set(hint);
  }
}
