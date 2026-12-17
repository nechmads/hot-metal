import { describe, expect, it, vi } from "vitest";
import { loadBlogPosts, parseBlogFeed } from "../scripts/blog-feed";
import { STORY_BLOG_URL } from "../src/lib/blog-posts";

function feedItem(link: string) {
  return `<item><title>Writing &amp; publishing</title><link>${link}</link>
    <pubDate>Fri, 06 Mar 2026 11:33:57 GMT</pubDate>
    <description><![CDATA[Write <strong>in your own voice</strong>.]]></description></item>`;
}

describe("the marketing blog feed", () => {
  it("keeps unique story links and turns feed markup into plain text", () => {
    const link = `${STORY_BLOG_URL}/a-story`;
    const xml = `<rss><channel><link>${STORY_BLOG_URL}</link>
      ${feedItem(link)}${feedItem(link)}${feedItem("javascript:alert(1)")}
      ${feedItem("https://hot-metal-story.hotmetalapp.com.example.org/a-story")}
      ${feedItem("https://other.hotmetalapp.com/a-story")}</channel></rss>`;

    expect(parseBlogFeed(xml)).toEqual([{
      title: "Writing & publishing",
      link,
      description: "Write in your own voice.",
      pubDate: "2026-03-06T11:33:57.000Z",
    }]);
  });

  it("uses the same checked-in posts offline and after an unusable fetch", async () => {
    const fetchFeed = vi.fn<typeof fetch>().mockResolvedValue(new Response("<html>Unavailable</html>"));
    const offline = await loadBlogPosts({ offline: true, fetchFeed });
    expect(fetchFeed).not.toHaveBeenCalled();
    expect(offline).toHaveLength(4);
    expect(offline[0]?.link).toBe(`${STORY_BLOG_URL}/mobile-view-is-here`);
    expect(await loadBlogPosts({ fetchFeed })).toEqual(offline);
    expect(fetchFeed).toHaveBeenCalledWith(`${STORY_BLOG_URL}/rss`, expect.objectContaining({ redirect: "error" }));
  });
});
