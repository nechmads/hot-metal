import type { APIContext } from 'astro';
import { loadBranding, type PublicationBranding } from '../dl/publication';
import { listPublishedPosts } from '../dl/posts';
import { cachePublicPage, POSTS_TAG } from './page-cache';
import { sanitizeCmsContent } from './sanitize';

export type FeedFormat = 'rss' | 'atom';
/** `partial` carries each post's excerpt; `full` carries the whole post as HTML. */
export type FeedVariant = 'partial' | 'full';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

type FeedSwitches = Pick<PublicationBranding, 'feedFullEnabled' | 'feedPartialEnabled'>;

/**
 * The feed a page advertises for discovery (`<link rel="alternate">`): the
 * excerpt feed, else the full-post feed, else none when both are off.
 */
export function feedDiscoveryUrl(baseUrl: string, switches: FeedSwitches): string | undefined {
  if (switches.feedPartialEnabled) return `${baseUrl}/rss`;
  if (switches.feedFullEnabled) return `${baseUrl}/rss/full`;
  return undefined;
}

/**
 * Serve one of the blog's four feeds: `/rss`, `/atom` (excerpts) and
 * `/rss/full`, `/atom/full` (whole posts), following the blog's switches
 * ("Feed with excerpts" / "Feed with full posts"):
 *
 * - A full-post feed that is off answers 404.
 * - An excerpt feed that is off redirects to the full-post feed when that one
 *   is on. Every template links to `/rss`, so this keeps those links and
 *   existing subscriptions working. With both off it answers 404.
 */
export async function feedResponse(context: APIContext, format: FeedFormat, variant: FeedVariant): Promise<Response> {
  const baseUrl = new URL(context.request.url).origin;
  const [{ branding, live }, { posts, cacheHint, ok }] = await Promise.all([loadBranding(), listPublishedPosts()]);

  const enabled = variant === 'full' ? branding.feedFullEnabled : branding.feedPartialEnabled;
  if (!enabled) {
    if (variant === 'partial' && branding.feedFullEnabled) {
      return Response.redirect(`${baseUrl}/${format}/full`, 302);
    }
    return new Response('Not Found', { status: 404 });
  }

  cachePublicPage(context.cache, { live: live && ok, hints: [cacheHint], tags: [POSTS_TAG] });

  const path = `/${format}${variant === 'full' ? '/full' : ''}`;
  const description = branding.description ?? branding.name;
  const body = (post: (typeof posts)[number]) =>
    // The post page sanitizes the body before rendering it; the feed does too.
    variant === 'full' ? sanitizeCmsContent(post.content) : (post.excerpt ?? post.hook ?? '');

  if (format === 'rss') {
    const items = posts.map((post) => {
      const postUrl = `${baseUrl}/${post.slug}`;
      const pubDate = new Date(post.publishedAt ?? post.createdAt).toUTCString();
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${postUrl}</link>
      <description>${escapeXml(body(post))}</description>
      <pubDate>${pubDate}</pubDate>
      <guid isPermaLink="true">${postUrl}</guid>
    </item>`;
    });

    return xmlResponse(
      `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(branding.name)}</title>
    <link>${baseUrl}</link>
    <description>${escapeXml(description)}</description>
    <language>en</language>
    <atom:link href="${baseUrl}${path}" rel="self" type="application/rss+xml" />
${items.join('\n')}
  </channel>
</rss>`,
      'application/rss+xml',
    );
  }

  // The feed-level <updated> is the newest post's, or now for an empty blog.
  const feedUpdated =
    posts.length > 0
      ? new Date(posts[0].updatedAt ?? posts[0].publishedAt ?? posts[0].createdAt).toISOString()
      : new Date().toISOString();

  const entries = posts.map((post) => {
    const postUrl = `${baseUrl}/${post.slug}`;
    const updated = new Date(post.updatedAt ?? post.publishedAt ?? post.createdAt).toISOString();
    const element =
      variant === 'full'
        ? `<content type="html">${escapeXml(body(post))}</content>`
        : `<summary>${escapeXml(body(post))}</summary>`;
    return `  <entry>
    <title>${escapeXml(post.title)}</title>
    <link href="${postUrl}" rel="alternate" type="text/html" />
    <id>${postUrl}</id>
    <updated>${updated}</updated>
    ${element}
    <author>
      <name>${escapeXml(post.author)}</name>
    </author>
  </entry>`;
  });

  return xmlResponse(
    `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(branding.name)}</title>
  <subtitle>${escapeXml(description)}</subtitle>
  <link href="${baseUrl}" rel="alternate" type="text/html" />
  <link href="${baseUrl}${path}" rel="self" type="application/atom+xml" />
  <id>${baseUrl}/</id>
  <updated>${feedUpdated}</updated>
${entries.join('\n')}
</feed>`,
    'application/atom+xml',
  );
}

function xmlResponse(xml: string, contentType: string): Response {
  return new Response(xml, {
    headers: {
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*',
    },
  });
}
