export const BLOG_POSTS_ASSET = "/blog-posts.json";
export const BLOG_POSTS_DATA_ID = "hotmetal-blog-posts";
export const BLOG_POSTS_LIST_ID = "hotmetal-blog-list";
export const STORY_BLOG_URL = "https://hot-metal-story.hotmetalapp.com";

export type BlogPost = {
  title: string;
  link: string;
  description: string;
  pubDate: string;
};

export function escapeBlogPostsJson(json: string): string {
  return json.replace(/</g, "\\u003c");
}
