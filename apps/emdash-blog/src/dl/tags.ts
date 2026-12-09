import type { Post } from '@hotmetal/content-core';
import { tagSlug } from '../lib/site-routes';

/**
 * A post's labels: its topics, then its tags, as the article page shows them.
 * Both fields are comma-separated text written by Hot Metal (not an EmDash
 * taxonomy), so tag pages filter the published posts in memory. Blogs here hold
 * tens to hundreds of posts, which the archive page already loads in full.
 */
export function postLabels(post: Post): string[] {
  const split = (value?: string) =>
    value ? value.split(',').map((label) => label.trim()).filter(Boolean) : [];
  return [...split(post.topics), ...split(post.tags)];
}

/** Posts filed under the tag with this slug, plus the label as written on the newest one. */
export function postsForTag(posts: Post[], slug: string): { name: string | null; posts: Post[] } {
  let name: string | null = null;
  const tagged = posts.filter((post) => {
    const match = postLabels(post).find((label) => tagSlug(label) === slug);
    if (match && name === null) name = match;
    return Boolean(match);
  });
  return { name, posts: tagged };
}

/** Every tag slug in use, for the sitemap. */
export function allTagSlugs(posts: Post[]): string[] {
  return [...new Set(posts.flatMap((post) => postLabels(post).map(tagSlug)))];
}
