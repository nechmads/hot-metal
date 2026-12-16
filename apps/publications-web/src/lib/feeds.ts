/** The two feed switches in a blog's settings. */
export interface FeedSwitches {
  feedFullEnabled: boolean;
  feedPartialEnabled: boolean;
}

/**
 * The feed a page advertises for discovery (`<link rel="alternate">`): the
 * excerpt feed, else the full-post feed, else none when both are off.
 * Mirrors `apps/emdash-blog/src/lib/feeds.ts`.
 */
export function feedDiscoveryUrl(baseUrl: string, switches: FeedSwitches): string | undefined {
  if (switches.feedPartialEnabled) return `${baseUrl}/rss`;
  if (switches.feedFullEnabled) return `${baseUrl}/rss/full`;
  return undefined;
}

/**
 * The answer for an excerpt feed (`/rss`, `/atom`) whose switch is off: a
 * redirect to the full-post feed when that one is on, since every template
 * links to `/rss`, else 404.
 */
export function excerptFeedOff(baseUrl: string, format: 'rss' | 'atom', switches: FeedSwitches): Response {
  if (switches.feedFullEnabled) return Response.redirect(`${baseUrl}/${format}/full`, 302);
  return new Response('Not Found', { status: 404 });
}
