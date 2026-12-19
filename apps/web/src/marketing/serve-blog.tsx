import { renderToString } from "react-dom/server";
import { BlogPostList } from "./BlogPostList";
import { fetchBlogPosts } from "../lib/blog-feed";
import { BLOG_POSTS_ASSET, BLOG_POSTS_DATA_ID, BLOG_POSTS_LIST_ID, escapeBlogPostsJson, type BlogPost } from "../lib/blog-posts";

const FRESH_MS = 5 * 60 * 1000;
const STALE_SECONDS = 24 * 60 * 60;
const RETRY_SECONDS = 30;
const CACHE_NAME = "hotmetal-story-feed-v1";
const CACHE_KEY = `https://hotmetalapp.com${BLOG_POSTS_ASSET}`;
const RETRY_KEY = `${CACHE_KEY}?refresh=backoff`;

type Snapshot = { fetchedAt: number; posts: BlogPost[] };
type BlogEnv = Pick<Env, "PUBLICATIONS_WEB" | "ASSETS">;

// Only the invocation that claims this flag owns the refresh and its I/O.
let refreshing = false;

function readSnapshot(cache: Cache): Promise<Snapshot | undefined> {
  return cache.match(CACHE_KEY)
    .then((response) => response?.json<Snapshot>())
    .catch(() => undefined);
}

function snapshotAge(snapshot?: Snapshot): number {
  return snapshot ? Date.now() - snapshot.fetchedAt : Infinity;
}

async function refreshSnapshot(cache: Cache, publications: Fetcher): Promise<void> {
  try {
    // A refresh may have finished since the request read its snapshot.
    const [latest, backoff] = await Promise.all([readSnapshot(cache), cache.match(RETRY_KEY)]);
    if (snapshotAge(latest) < FRESH_MS || backoff) return;

    let posts: BlogPost[];
    try {
      posts = await fetchBlogPosts((url, init) => publications.fetch(url, init));
    } catch (error) {
      console.warn("Could not refresh the Hot Metal Story snapshot", error);
      // Suppress retries at this cache location without rewriting or extending
      // the last good snapshot.
      await cache.put(RETRY_KEY, new Response(null, {
        headers: { "Cache-Control": `max-age=${RETRY_SECONDS}` },
      }));
      return;
    }

    const snapshot: Snapshot = { fetchedAt: Date.now(), posts };
    await cache.put(CACHE_KEY, Response.json(snapshot, {
      headers: { "Cache-Control": `max-age=${STALE_SECONDS}` },
    }));
  } catch (error) {
    console.warn("Could not update the Hot Metal Story cache", error);
  } finally {
    refreshing = false;
  }
}

async function getSnapshot(publications: Fetcher, ctx: ExecutionContext): Promise<BlogPost[] | undefined> {
  const cache = await caches.open(CACHE_NAME).catch(() => undefined);
  if (!cache) return;

  const cached = await readSnapshot(cache);
  const age = snapshotAge(cached);
  if (age >= FRESH_MS && !refreshing) {
    refreshing = true;
    ctx.waitUntil(refreshSnapshot(cache, publications));
  }
  return age < STALE_SECONDS * 1000 ? cached?.posts : undefined;
}

export async function serveBlog(request: Request, url: URL, env: BlogEnv, ctx: ExecutionContext): Promise<Response> {
  const head = request.method === "HEAD";
  if (!head && request.method !== "GET") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  const posts = await getSnapshot(env.PUBLICATIONS_WEB, ctx);
  const json = url.pathname === BLOG_POSTS_ASSET;
  // The Worker cache owns freshness for both representations. In particular,
  // a cached build response must not mask a successful live refresh.
  const responseHeaders = { "Cache-Control": "no-store" };
  if (json && posts) {
    return new Response(head ? null : JSON.stringify(posts), {
      headers: { ...responseHeaders, "Content-Type": "application/json" },
    });
  }

  // Use a clean asset request so a conditional browser request cannot return
  // a 304 for the build artifact while we are serving a different snapshot.
  const asset = await env.ASSETS.fetch(new Request(new URL(url.pathname, url.origin), {
    method: request.method,
  }));
  if (json && !asset.headers.get("Content-Type")?.startsWith("application/json")) {
    // Vite dev can run without the prerendered JSON asset.
    await asset.body?.cancel();
    return new Response(head ? null : "[]", {
      headers: { ...responseHeaders, "Content-Type": "application/json" },
    });
  }

  const response = new Response(asset.body, asset);
  response.headers.set("Cache-Control", responseHeaders["Cache-Control"]);
  response.headers.delete("ETag");
  response.headers.delete("Last-Modified");
  if (posts) response.headers.delete("Content-Length");
  if (head || !posts || !response.ok || json) return response;

  const list = renderToString(<BlogPostList posts={posts} />);
  const bootData = escapeBlogPostsJson(JSON.stringify(posts));
  return new HTMLRewriter()
    .on(`#${BLOG_POSTS_LIST_ID}`, { element: (element) => { element.replace(list, { html: true }); } })
    .on(`#${BLOG_POSTS_DATA_ID}`, { element: (element) => { element.setInnerContent(bootData, { html: true }); } })
    .transform(response);
}
