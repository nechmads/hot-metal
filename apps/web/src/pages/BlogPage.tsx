import { useEffect, useState } from "react";
import { Link } from "react-router";
import { MarketingLayout } from "@/marketing/MarketingLayout";
import { BlogPostList } from "@/marketing/BlogPostList";

import { BLOG_POSTS_ASSET, BLOG_POSTS_DATA_ID, type BlogPost } from "@/lib/blog-posts";

export function BlogPage() {
  const [posts, setPosts] = useState<BlogPost[] | undefined>(() => {
    const data = document.getElementById(BLOG_POSTS_DATA_ID)?.textContent;
    return data ? JSON.parse(data) : undefined;
  });

  useEffect(() => {
    // The direct load uses the embedded snapshot once. A later visit through
    // the router should fetch the current snapshot, even in the same document.
    document.getElementById(BLOG_POSTS_DATA_ID)?.remove();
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
          <BlogPostList posts={posts} />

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
