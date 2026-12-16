import type { APIContext } from 'astro';
import { env } from 'cloudflare:workers';
import { resolvePublicationForPage } from '../../lib/resolve-or-redirect';
import { listPublishedPosts } from '../../dl/posts';
import { firstPostDate } from '../../lib/dates';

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
  // Off when "Feed with full posts" is switched off in the blog's settings.
  if (!publication.feedFullEnabled) {
    return new Response('Not Found', { status: 404 });
  }
  if (!publication.cmsPublicationId) {
    return new Response('Publication not found', { status: 404 });
  }

  const posts = await listPublishedPosts(env, publication.cmsPublicationId);
  const description = publication.description ?? publication.name;

  const feedUpdated = posts.length > 0
    ? (firstPostDate(posts[0].updatedAt, posts[0].publishedAt, posts[0].createdAt) ?? new Date()).toISOString()
    : new Date().toISOString();

  const entries = posts.map((post) => {
    const postUrl = `${baseUrl}/${post.slug}`;
    // <updated> is required in Atom: fall back to now when no date reads.
    const updated = (firstPostDate(post.updatedAt, post.publishedAt, post.createdAt) ?? new Date()).toISOString();

    return `  <entry>
    <title>${escapeXml(post.title)}</title>
    <link href="${postUrl}" rel="alternate" type="text/html" />
    <id>${postUrl}</id>
    <updated>${updated}</updated>
    <content type="html">${escapeXml(post.content)}</content>
    <author>
      <name>${escapeXml(post.author)}</name>
    </author>
  </entry>`;
  });

  const atom = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(publication.name)}</title>
  <subtitle>${escapeXml(description)}</subtitle>
  <link href="${baseUrl}" rel="alternate" type="text/html" />
  <link href="${baseUrl}/atom/full" rel="self" type="application/atom+xml" />
  <id>${baseUrl}/</id>
  <updated>${feedUpdated}</updated>
${entries.join('\n')}
</feed>`;

  return new Response(atom, {
    headers: {
      'Content-Type': 'application/atom+xml',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
