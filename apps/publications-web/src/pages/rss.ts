import type { APIContext } from 'astro';
import { env } from 'cloudflare:workers';
import { resolvePublicationForPage } from '../lib/resolve-or-redirect';
import { listPublishedPosts } from '../dl/posts';
import { firstPostDate } from '../lib/dates';
import { excerptFeedOff } from '../lib/feeds';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET(context: APIContext): Promise<Response> {
  const resolved = await resolvePublicationForPage(context.locals, context.request, env.DAL, env.DEV_PUBLICATION_SLUG);

  if (!resolved || resolved instanceof Response) {
    return resolved ?? new Response('Publication not found', { status: 404 });
  }

  const { publication, canonicalBase: baseUrl } = resolved;
  // "Feed with excerpts" is off: send readers to the full-post feed, if on.
  if (!publication.feedPartialEnabled) {
    return excerptFeedOff(baseUrl, 'rss', publication);
  }
  if (!publication.cmsPublicationId) {
    return new Response('Publication not found', { status: 404 });
  }

  const posts = await listPublishedPosts(env, publication.cmsPublicationId);

  const description = publication.description ?? publication.name;

  const items = posts.map((post) => {
    const postUrl = `${baseUrl}/${post.slug}`;
    // A post with no readable date gets no <pubDate> (optional in RSS) rather than "Invalid Date".
    const pubDate = firstPostDate(post.publishedAt, post.createdAt)?.toUTCString();
    const excerpt = post.excerpt ?? post.hook ?? '';

    return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${postUrl}</link>
      <description>${escapeXml(excerpt)}</description>
${pubDate ? `      <pubDate>${pubDate}</pubDate>\n` : ''}      <guid isPermaLink="true">${postUrl}</guid>
    </item>`;
  });

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(publication.name)}</title>
    <link>${baseUrl}</link>
    <description>${escapeXml(description)}</description>
    <language>en</language>
    <atom:link href="${baseUrl}/rss" rel="self" type="application/rss+xml" />
${items.join('\n')}
  </channel>
</rss>`;

  return new Response(rss, {
    headers: {
      'Content-Type': 'application/rss+xml',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
