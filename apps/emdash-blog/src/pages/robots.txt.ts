import type { APIContext } from 'astro';
import { cachePublicPage } from '../lib/page-cache';

export async function GET(context: APIContext): Promise<Response> {
  const baseUrl = new URL(context.request.url).origin;
  cachePublicPage(context.cache, { live: true });

  const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;

  return new Response(robotsTxt, {
    headers: {
      'Content-Type': 'text/plain',
    },
  });
}
