import { readFile } from "node:fs/promises";
import { fetchBlogPosts, parseBlogFeed } from "../src/lib/blog-feed";
import type { BlogPost } from "../src/lib/blog-posts";

const snapshotPath = new URL("./fixtures/story-blog.xml", import.meta.url);

export async function loadBlogPosts({ offline = false, fetchFeed = fetch } = {}): Promise<BlogPost[]> {
  if (!offline) {
    try {
      return await fetchBlogPosts(fetchFeed);
    } catch (error) {
      console.warn("  Story RSS unavailable, using the checked-in snapshot.", error);
    }
  }

  return parseBlogFeed(await readFile(snapshotPath, "utf-8"));
}
