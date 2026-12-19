import { ArrowRight } from "./icons";
import { BLOG_POSTS_LIST_ID, STORY_BLOG_URL, type BlogPost } from "../lib/blog-posts";

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function BlogPostList({ posts }: { posts: BlogPost[] }) {
  if (posts.length === 0) {
    return (
      <p id={BLOG_POSTS_LIST_ID} className="pg-state">
        Browse the latest posts on <a className="link" href={STORY_BLOG_URL}>Hot Metal Story</a>.
      </p>
    );
  }

  return (
    <ul id={BLOG_POSTS_LIST_ID} className="posts">
      {posts.map((post) => (
        <li key={post.link}>
          <a href={post.link} target="_blank" rel="noopener noreferrer" className="post">
            <h2>{post.title}</h2>
            {post.pubDate ? <time dateTime={post.pubDate}>{formatDate(post.pubDate)}</time> : null}
            {post.description ? <p>{post.description}</p> : null}
            <span className="link">
              Read more
              <ArrowRight />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
