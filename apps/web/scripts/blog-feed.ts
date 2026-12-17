import { readFile } from "node:fs/promises";
import { DomUtils, parseDocument, parseFeed } from "htmlparser2";
import { STORY_BLOG_URL, type BlogPost } from "../src/lib/blog-posts";

const RSS_URL = `${STORY_BLOG_URL}/rss`;
const snapshotPath = new URL("./fixtures/story-blog.xml", import.meta.url);

export function parseBlogFeed(xml: string): BlogPost[] {
  const feed = parseFeed(xml, { xmlMode: true });
  if (feed?.type !== "rss" || feed.link?.replace(/\/$/, "") !== STORY_BLOG_URL) {
    throw new Error("Expected the Hot Metal Story RSS channel");
  }

  const posts = new Map<string, BlogPost>();
  for (const { title, link, description, pubDate } of feed.items) {
    const url = link && URL.canParse(link) ? new URL(link) : null;
    if (!title || !url || url.origin !== STORY_BLOG_URL || url.username || url.password
      || url.search || url.hash || !/^\/[^/]+$/.test(url.pathname)) continue;
    if (posts.has(url.href)) continue;

    posts.set(url.href, {
      title,
      link: url.href,
      description: description ? DomUtils.textContent(parseDocument(description)).trim() : "",
      pubDate: pubDate && Number.isFinite(pubDate.getTime()) ? pubDate.toISOString() : "",
    });
  }

  if (posts.size === 0) throw new Error("No usable RSS posts");
  return [...posts.values()];
}

export async function loadBlogPosts({ offline = false, fetchFeed = fetch } = {}): Promise<BlogPost[]> {
  if (!offline) {
    try {
      const response = await fetchFeed(RSS_URL, {
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parseBlogFeed(await response.text());
    } catch (error) {
      console.warn("  Story RSS unavailable, using the checked-in snapshot.", error);
    }
  }

  return parseBlogFeed(await readFile(snapshotPath, "utf-8"));
}
