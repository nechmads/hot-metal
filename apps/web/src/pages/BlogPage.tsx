import { useEffect, useState } from "react";
import { Link } from "react-router";
import { MarketingLayout } from "@/marketing/MarketingLayout";
import { ArrowRight } from "@/marketing/icons";

const RSS_URL = "https://hot-metal-story.hotmetalapp.com/rss";

type BlogPost = {
  title: string;
  link: string;
  description: string;
  pubDate: string;
};

function stripHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.body.textContent ?? "";
}

function parseRssFeed(xml: string): BlogPost[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "text/xml");

  const parseError = doc.querySelector("parsererror");
  if (parseError) {
    console.warn("RSS parse error:", parseError.textContent);
    return [];
  }

  const items = doc.querySelectorAll("item");

  return Array.from(items).map((item) => ({
    title: item.querySelector("title")?.textContent ?? "",
    link: item.querySelector("link")?.textContent ?? "",
    description: stripHtml(
      item.querySelector("description")?.textContent ?? "",
    ),
    pubDate: item.querySelector("pubDate")?.textContent ?? "",
  }));
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function toIsoDate(dateStr: string): string | undefined {
  const date = new Date(dateStr);
  return isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function BlogPage() {
  return <BlogContent />;
}

export function BlogContent() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(RSS_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch RSS feed`);
        return res.text();
      })
      .then((xml) => {
        setPosts(parseRssFeed(xml));
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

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
          {loading ? (
            <p className="pg-state">Loading posts...</p>
          ) : error ? (
            <p className="pg-state">Couldn't load posts right now. Check back soon.</p>
          ) : posts.length === 0 ? (
            <p className="pg-state">No posts yet — stay tuned.</p>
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
            <h2 className="pg-h2">Ready to get started?</h2>
            <p className="pg-p">
              Sign up free and start building your content engine today.
              Consistency loves company.
            </p>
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
        <time dateTime={toIsoDate(post.pubDate)}>{formatDate(post.pubDate)}</time>
      ) : null}
      {post.description ? <p>{post.description}</p> : null}
      <span className="link">
        Read more
        <ArrowRight />
      </span>
    </a>
  );
}
