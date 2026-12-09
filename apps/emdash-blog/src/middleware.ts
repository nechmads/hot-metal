import { defineMiddleware } from 'astro:middleware';
import { SITE_VERSION_HEADER } from './lib/page-cache';

/**
 * Make every GET response vary on the dispatcher's site-version header, so the
 * Workers Cache stores a separate copy per publication version and host (see
 * `SITE_VERSION_HEADER`). Applied to all GET responses rather than only cached
 * ones: the adapter decides cacheability after this middleware runs, and a `Vary`
 * on an uncached response is harmless.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  if (context.request.method !== 'GET' && context.request.method !== 'HEAD') return response;
  return withVary(response, SITE_VERSION_HEADER);
});

function withVary(response: Response, header: string): Response {
  const current = response.headers.get('Vary');
  if (current === '*') return response;
  const names = current ? current.split(',').map((name) => name.trim().toLowerCase()) : [];
  if (names.includes(header)) return response;
  const value = current ? `${current}, ${header}` : header;
  try {
    response.headers.set('Vary', value);
    return response;
  } catch {
    // Redirects and some framework responses have immutable headers.
    const copy = new Response(response.body, response);
    copy.headers.set('Vary', value);
    return copy;
  }
}
