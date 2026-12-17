import { useEffect, useState } from "react";
import { Link } from "react-router";
import { MarketingLayout } from "@/marketing/MarketingLayout";
import { ArrowRight } from "@/marketing/icons";

import { BLOG_POSTS_ASSET, BLOG_POSTS_DATA_ID, STORY_BLOG_URL, type BlogPost } from "@/lib/blog-posts";

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function BlogPage() {
  const [posts, setPosts] = useState<BlogPost[] | undefined>(() => {
    const data = document.getElementById(BLOG_POSTS_DATA_ID)?.textContent;
    return data ? JSON.parse(data) : undefined;
  });

  useEffect(() => {
    if (posts) return;
    const request = new AbortController();
    fetch(BLOG_POSTS_ASSET, { signal: request.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Blog posts asset is unavailable");
        return response.json() as Promise<BlogPost[]>;
      })
      .then(setPosts)
      .catch(() => {
        if (!request.signal.aborted) setPosts([]);
      });
    return () => request.abort();
  }, [posts]);

  return <BlogContent posts={posts ?? []} />;
}

export function BlogContent({ posts }: { posts: BlogPost[] }) {
  return (
    <MarketingLayout>
      <div className="pg">
        <header className="pg-head">
          <h1>Blog</h1>
          <p className="sub">
            Behind the scenes of building Hot Metal — product updates, writing
            experiments, and lessons learned shipping an AI content engine.
          </p>
        </header>

        <div className="pg-body pg-narrow">
          {posts.length === 0 ? (
            <p className="pg-state">Browse the latest posts on <a className="link" href={STORY_BLOG_URL}>Hot Metal Story</a>.</p>
          ) : (
            <ul className="posts">
              {posts.map((post) => (
                <li key={post.link}>
                  <BlogPostCard post={post} />
                </li>
              ))}
            </ul>
          )}

          <section className="pg-cta">
            <h2 className="pg-h2">Write and publish in your own voice</h2>
            <p className="pg-p">Free plan. No credit card needed.</p>
            <div className="cta-row">
              <Link to="/sign-up" className="btn btn-p lg">
                Start writing free
              </Link>
              <Link to="/" className="link">
                Back to home
              </Link>
            </div>
          </section>
        </div>
      </div>
    </MarketingLayout>
  );
}

/** A post: its title first, then the date (no small text above the headline). */
function BlogPostCard({ post }: { post: BlogPost }) {
  return (
    <a
      href={post.link}
      target="_blank"
      rel="noopener noreferrer"
      className="post"
    >
      <h2>{post.title}</h2>
      {post.pubDate ? (
        <time dateTime={post.pubDate}>{formatDate(post.pubDate)}</time>
      ) : null}
      {post.description ? <p>{post.description}</p> : null}
      <span className="link">
        Read more
        <ArrowRight />
      </span>
    </a>
  );
}
