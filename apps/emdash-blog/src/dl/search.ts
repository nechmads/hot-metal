import type { Post } from '@hotmetal/content-core';
import { getEmDashCollection, search } from 'emdash';
import { entryToPost } from './posts';

/** Results per search page. */
export const SEARCH_PAGE_SIZE = 20;
/** Longer input is cut, not rejected: a pasted paragraph still finds something. */
export const SEARCH_MAX_QUERY_LENGTH = 200;

export type SearchOutcome =
  | { ok: true; posts: Post[]; nextCursor?: string }
  | { ok: false };

/** Trim and bound the `?q=` value. Empty string means "no search yet". */
export function normalizeSearchQuery(raw: string | null): string {
  return (raw ?? '').trim().slice(0, SEARCH_MAX_QUERY_LENGTH);
}

/**
 * Full-text search over published posts, using the index EmDash keeps for the
 * `posts` collection (enabled by `"search"` in `seed/seed.json`; only fields
 * marked `searchable` there are indexed: title and body).
 *
 * The index returns ids in rank order; the posts are then loaded in one query
 * and put back in that order, so each template's own list component can show
 * them (image, date, excerpt) exactly like the archive.
 *
 * A failed search (no index yet, or a query FTS5 cannot parse that EmDash's
 * escaping missed) returns `{ ok: false }` rather than throwing, so the page can
 * say so instead of erroring.
 */
export async function searchPosts(query: string, cursor?: string): Promise<SearchOutcome> {
  try {
    const { items, nextCursor } = await search(query, {
      collections: ['posts'],
      status: 'published',
      limit: SEARCH_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
    const slugs = items.map((item) => item.slug).filter((slug): slug is string => Boolean(slug));
    if (slugs.length === 0) return { ok: true, posts: [], nextCursor: undefined };

    const { entries, error } = await getEmDashCollection('posts', {
      status: 'published',
      where: { slug: slugs },
      limit: slugs.length,
    });
    // EmDash reports a read failure as `error` with no entries, not a throw.
    if (error) throw error;
    const bySlug = new Map(entries.map((entry) => [entry.id, entryToPost(entry)]));
    const posts = slugs.map((slug) => bySlug.get(slug)).filter((post): post is Post => Boolean(post));
    return { ok: true, posts, nextCursor };
  } catch (error) {
    console.error('[search] query failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false };
  }
}
