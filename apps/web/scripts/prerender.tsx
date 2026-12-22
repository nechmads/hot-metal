/**
 * Pre-render public marketing pages to static HTML at build time.
 *
 * Runs after `vite build`. Reads the built index.html as a template (to extract
 * hashed CSS/JS asset references), renders each page component to HTML using
 * react-dom/server + StaticRouter, and writes full HTML documents to dist/client/.
 * Also writes sitemap.xml for the same pages.
 *
 * Cloudflare's asset pipeline serves these static files directly for matching
 * routes; unmatched routes still fall back to index.html (SPA mode).
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { renderToString } from "react-dom/server";
import React from "react";
import { StaticRouter } from "react-router";

import { HomePage } from "../src/marketing/HomePage";
import { CompaniesPage } from "../src/marketing/CompaniesPage";
import { AgentsPage } from "../src/marketing/AgentsPage";
import { ChatGptComparisonPage, GhostComparisonPage, MediumComparisonPage, SubstackComparisonPage, TypefullyComparisonPage } from "../src/marketing/ComparisonPage";
import { AboutPage } from "../src/pages/AboutPage";
import { FaqPage } from "../src/pages/FaqPage";
import { PrivacyPage } from "../src/pages/PrivacyPage";
import { TermsPage } from "../src/pages/TermsPage";
import { BlogContent } from "../src/pages/BlogPage";
import { PricingContent } from "../src/pages/PricingPage";
import { AnalyzePage } from "../src/pages/AnalyzePage";
import { BLOG_POSTS_ASSET, BLOG_POSTS_DATA_ID, escapeBlogPostsJson } from "../src/lib/blog-posts";
import { loadBlogPosts } from "./blog-feed";

import {
  pages,
  canonicalUrl,
  BASE_URL,
  OG_IMAGE,
  SITE_JSON_LD,
  type PageConfig,
} from "./prerender-config";

const DIST_CLIENT = join(import.meta.dirname, "../dist/client");

// ── Read the built index.html to extract hashed asset references ─────

const template = readFileSync(join(DIST_CLIENT, "index.html"), "utf-8");

// Extract all CSS <link> tags and JS <script> tags from the built template
const cssLinks = template.match(/<link[^>]*rel="stylesheet"[^>]*>/g) || [];
const jsScripts =
  template.match(/<script[^>]*type="module"[^>]*>[\s\S]*?<\/script>/g) || [];

const blogPosts = await loadBlogPosts({ offline: process.env.HOTMETAL_BLOG_OFFLINE === "1" });
const blogPostsJson = JSON.stringify(blogPosts);
writeFileSync(join(DIST_CLIENT, BLOG_POSTS_ASSET.slice(1)), blogPostsJson, "utf-8");

// ── Component map ────────────────────────────────────────────────────

const componentMap: Record<string, React.FC> = {
  HomePage,
  CompaniesPage,
  AgentsPage,
  ChatGptComparisonPage,
  GhostComparisonPage,
  MediumComparisonPage,
  SubstackComparisonPage,
  TypefullyComparisonPage,
  AboutPage,
  FaqPage,
  PrivacyPage,
  TermsPage,
  BlogContent: () => <BlogContent posts={blogPosts} />,
  PricingContent,
  AnalyzePage,
};

// ── Render each page ─────────────────────────────────────────────────

const problems: string[] = [];

for (const page of pages) {
  const Component = componentMap[page.component];
  if (!Component) {
    problems.push(`${page.path}: component "${page.component}" is not in the component map`);
    continue;
  }

  const html = renderToString(
    <StaticRouter location={page.path}>
      <div
        className="bg-white text-[#0a0a0a] antialiased transition-colors selection:bg-amber-200 selection:text-amber-900 dark:bg-[#0a0a0a] dark:text-[#fafafa]"
        style={{ fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif" }}
      >
        <Component />
      </div>
    </StaticRouter>
  );

  // Search engines expect one main heading per page.
  const h1Count = (html.match(/<h1[\s>]/g) || []).length;
  if (h1Count !== 1) problems.push(`${page.path}: expected exactly one <h1>, found ${h1Count}`);

  const fullHtml = buildHtmlDocument(page, html, jsonLdFor(page, html));

  const outputPath = join(DIST_CLIENT, page.outputPath);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, fullHtml, "utf-8");

  console.log(`  Pre-rendered: ${page.path} -> ${page.outputPath}`);
}

if (problems.length) {
  console.error(`\nPre-render failed:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}

writeFileSync(join(DIST_CLIENT, "sitemap.xml"), buildSitemap(pages), "utf-8");
console.log(`\nPre-rendered ${pages.length} pages and sitemap.xml.`);

// ── Structured data ──────────────────────────────────────────────────

/**
 * The site-wide nodes, the page's own nodes, and an FAQPage built from the
 * page's rendered <details> questions, so the markup always matches what
 * visitors can read.
 */
function jsonLdFor(page: PageConfig, bodyHtml: string): string {
  const graph: Record<string, unknown>[] = [...SITE_JSON_LD, ...(page.jsonLd ?? [])];
  const faq = extractFaq(bodyHtml);
  if (faq.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${canonicalUrl(page.path)}#faq`,
      mainEntity: faq.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    });
  }
  // "<" is escaped so no string inside can close the script element early.
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(
    /</g,
    "\\u003c"
  );
}

function extractFaq(html: string): { question: string; answer: string }[] {
  const out: { question: string; answer: string }[] = [];
  for (const [, inner] of html.matchAll(/<details[^>]*>([\s\S]*?)<\/details>/g)) {
    const summary = inner.match(/<summary[^>]*>([\s\S]*?)<\/summary>/);
    if (!summary) continue;
    const question = toText(summary[1]);
    const answer = toText(inner.replace(summary[0], ""));
    if (question && answer) out.push({ question, answer });
  }
  return out;
}

function toText(fragment: string): string {
  return decodeEntities(
    fragment
      .replace(/<svg[\s\S]*?<\/svg>/g, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?’)])/g, "$1")
    .trim();
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

// ── Sitemap ──────────────────────────────────────────────────────────

function buildSitemap(list: PageConfig[]): string {
  const urls = list
    .map(
      (p) => `  <url>
    <loc>${escapeHtml(canonicalUrl(p.path))}</loc>
    <priority>${p.sitemapPriority.toFixed(1)}</priority>
  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

// ── HTML document builder ────────────────────────────────────────────

function buildHtmlDocument(page: PageConfig, bodyHtml: string, jsonLd: string): string {
  const url = canonicalUrl(page.path);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(page.title)}</title>
    <meta name="description" content="${escapeAttr(page.description)}" />
    <link rel="canonical" href="${escapeAttr(url)}" />
    <meta name="theme-color" content="#faf9f7" />

    <!-- Open Graph -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Hot Metal" />
    <meta property="og:title" content="${escapeAttr(page.ogTitle)}" />
    <meta property="og:description" content="${escapeAttr(page.ogDescription)}" />
    <meta property="og:url" content="${escapeAttr(url)}" />
    <meta property="og:image" content="${escapeAttr(OG_IMAGE.url)}" />
    <meta property="og:image:width" content="${OG_IMAGE.width}" />
    <meta property="og:image:height" content="${OG_IMAGE.height}" />
    <meta property="og:image:alt" content="${escapeAttr(OG_IMAGE.alt)}" />
    <meta property="og:locale" content="en_US" />

    <!-- Twitter / X -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeAttr(page.ogTitle)}" />
    <meta name="twitter:description" content="${escapeAttr(page.ogDescription)}" />
    <meta name="twitter:image" content="${escapeAttr(OG_IMAGE.url)}" />
    <meta name="twitter:image:alt" content="${escapeAttr(OG_IMAGE.alt)}" />

    <script type="application/ld+json">${jsonLd}</script>


    <!-- Favicon & icons -->
    <link rel="icon" href="/icons/favicon.ico" sizes="48x48" />
    <link rel="icon" href="/icons/favicon.svg" type="image/svg+xml" />
    <link rel="icon" href="/icons/favicon-96x96.png" type="image/png" sizes="96x96" />
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
    <link rel="manifest" href="/icons/site.webmanifest" />
    <link rel="alternate" type="text/plain" title="LLM-readable summary" href="${BASE_URL}/llms.txt" />

    <!-- The headline and UI fonts (Latin subsets), so the first paint uses them -->
    <link rel="preload" href="/fonts/v2/bricolage-grotesque-1.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="preload" href="/fonts/v2/geist-1.woff2" as="font" type="font/woff2" crossorigin />

    <style>
      html { background: #faf9f7; }
    </style>

    ${cssLinks.join("\n    ")}
    ${jsScripts.join("\n    ")}
  </head>
  <body>
    <div id="app">${bodyHtml}</div>
    ${page.path === "/blog" ? `<script id="${BLOG_POSTS_DATA_ID}" type="application/json">${escapeBlogPostsJson(blogPostsJson)}</script>` : ""}
  </body>
</html>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
