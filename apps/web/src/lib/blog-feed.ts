import { DomUtils, parseDocument, parseFeed } from "htmlparser2";
import { STORY_BLOG_URL, type BlogPost } from "./blog-posts";
import { SLUG_PATTERN } from "./slug";

const RSS_URL = `${STORY_BLOG_URL}/rss`;
const MAX_FEED_BYTES = 512 * 1024;
const MAX_POSTS = 50;

export function parseBlogFeed(xml: string): BlogPost[] {
  const feed = parseFeed(xml, { xmlMode: true });
  // The feed parser can recover items from a truncated response. Require the
  // closing tags the Story feed emits before accepting a replacement snapshot.
  if (feed?.type !== "rss" || feed.link?.replace(/\/$/, "") !== STORY_BLOG_URL
    || !/<\/channel>\s*<\/rss>\s*$/.test(xml)) {
    throw new Error("Expected the Hot Metal Story RSS channel");
  }

  const posts = new Map<string, BlogPost>();
  for (const { title, link, description, pubDate } of feed.items) {
    const slug = link?.startsWith(`${STORY_BLOG_URL}/`) && link.slice(STORY_BLOG_URL.length + 1);
    if (!title || !link || !slug || slug.length > 200 || !SLUG_PATTERN.test(slug) || posts.has(link)) continue;

    posts.set(link, {
      title: Array.from(title).slice(0, 300).join(""),
      link,
      description: description
        ? Array.from(DomUtils.textContent(parseDocument(description)).trim()).slice(0, 600).join("")
        : "",
      pubDate: pubDate && Number.isFinite(pubDate.getTime()) ? pubDate.toISOString() : "",
    });
  }

  if (posts.size === 0) throw new Error("No usable RSS posts");
  return [...posts.values()]
    .sort((a, b) => b.pubDate.localeCompare(a.pubDate))
    .slice(0, MAX_POSTS);
}

export async function fetchBlogPosts(fetchFeed: typeof fetch): Promise<BlogPost[]> {
  const response = await fetchFeed(RSS_URL, {
    redirect: "manual",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || !response.body || Number(response.headers.get("Content-Length")) > MAX_FEED_BYTES) {
    await response.body?.cancel();
    throw new Error(`Unusable Story RSS response (HTTP ${response.status})`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let xml = "";
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      bytes += chunk.value.byteLength;
      if (bytes > MAX_FEED_BYTES) throw new Error("Story RSS exceeds the size limit");
      xml += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  return parseBlogFeed(xml + decoder.decode());
}
