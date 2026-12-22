export const BASE_URL = process.env.SITE_URL ?? "https://hotmetalapp.com";

/** The share card for every public page (1200x630, the home hero). */
export const OG_IMAGE = {
  url: `${BASE_URL}/images/og-hotmetal.png`,
  width: 1200,
  height: 630,
  alt: "Hot Metal: the best way to write and publish in your own voice.",
};

export type PageConfig = {
  path: string;
  outputPath: string;
  component: string;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  /** Listed in sitemap.xml. Legal pages stay indexable but out of the sitemap's priority. */
  sitemapPriority: number;
  /** Extra JSON-LD nodes for this page (the site-wide ones are added for every page). */
  jsonLd?: Record<string, unknown>[];
};

export const canonicalUrl = (path: string) =>
  path === "/" ? `${BASE_URL}/` : `${BASE_URL}${path}`;

const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${BASE_URL}/#organization`,
  name: "Hot Metal",
  url: `${BASE_URL}/`,
  logo: `${BASE_URL}/icons/web-app-manifest-512x512.png`,
};

const WEBSITE = {
  "@type": "WebSite",
  "@id": `${BASE_URL}/#website`,
  name: "Hot Metal",
  url: `${BASE_URL}/`,
  description: "The blogging platform for the AI era.",
  publisher: { "@id": `${BASE_URL}/#organization` },
};

/** Site-wide nodes, emitted on every pre-rendered page. */
export const SITE_JSON_LD = [ORGANIZATION, WEBSITE];

// Plan facts mirror PricingPage (Creator free; Growth from $9/month).
const SOFTWARE_APPLICATION = {
  "@type": "SoftwareApplication",
  "@id": `${BASE_URL}/#app`,
  name: "Hot Metal",
  url: `${BASE_URL}/`,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description:
    "Talk an idea through, out loud or in chat. Hot Metal researches it, drafts it in your voice, and publishes it to your blog, LinkedIn and X.",
  publisher: { "@id": `${BASE_URL}/#organization` },
  offers: [
    {
      "@type": "Offer",
      name: "Creator",
      price: "0",
      priceCurrency: "USD",
      url: `${BASE_URL}/pricing`,
    },
    {
      "@type": "Offer",
      name: "Growth",
      price: "9",
      priceCurrency: "USD",
      url: `${BASE_URL}/pricing`,
    },
  ],
};

export const pages: PageConfig[] = [
  {
    path: "/",
    outputPath: "index.html",
    component: "HomePage",
    title: "Hot Metal: the blogging platform for the AI era",
    description:
      "The blogging platform for the AI era. Talk an idea through, out loud or in chat. Hot Metal researches it, drafts it in your voice, and publishes it. Free plan, no credit card needed.",
    ogTitle: "Hot Metal: the best way to write and publish in your own voice",
    ogDescription:
      "Talk an idea through, out loud or in chat. Hot Metal researches it, drafts it in your voice, and publishes it to your blog, LinkedIn and X.",
    sitemapPriority: 1.0,
    jsonLd: [SOFTWARE_APPLICATION],
  },
  {
    path: "/companies",
    outputPath: "companies/index.html",
    component: "CompaniesPage",
    title: "Hot Metal for companies: scale a content machine",
    description:
      "Run many blogs, each with its own topics, voice, look and custom domain, on Autopilot or semi-autopilot. Pull it all into your workflows with the API, MCP and RSS.",
    ogTitle: "Hot Metal for companies: scale a content machine",
    ogDescription:
      "Many blogs, each with its own topics, voice and schedule, on Autopilot or with a review step. Pull it all into your own workflows and agents.",
    sitemapPriority: 0.9,
  },
  {
    path: "/ai-agents",
    outputPath: "ai-agents/index.html",
    component: "AgentsPage",
    title: "Hot Metal for agents: connect your assistant or build on the API",
    description:
      "Add the Hot Metal MCP connector to Claude or another assistant and start stories by asking. Or build your own agent on the Agents API, with an OpenAPI spec.",
    ogTitle: "Hot Metal for agents",
    ogDescription:
      "Start stories from Claude or another assistant with the Hot Metal MCP connector, or build on the Agents API.",
    sitemapPriority: 0.8,
  },
  {
    path: "/pricing",
    outputPath: "pricing/index.html",
    component: "PricingContent",
    title: "Pricing: Hot Metal",
    description:
      "Start free with the Creator plan, no credit card needed. Growth adds more blogs, more posts a week, custom voices and longer Talk calls.",
    ogTitle: "Hot Metal pricing",
    ogDescription:
      "Start free, no credit card needed. Upgrade to Growth for more blogs, more posts and custom voices.",
    sitemapPriority: 0.8,
  },
  {
    path: "/faq",
    outputPath: "faq/index.html",
    component: "FaqPage",
    title: "FAQ: Hot Metal",
    description:
      "Answers about Hot Metal: how writing a story works, Talk, learning your voice, Autopilot, publishing to your blog, LinkedIn and X, plans, the API and your content.",
    ogTitle: "Hot Metal FAQ",
    ogDescription:
      "How writing, Talk, your voice, Autopilot and publishing work in Hot Metal.",
    sitemapPriority: 0.6,
  },
  {
    path: "/vs/substack",
    outputPath: "vs/substack/index.html",
    component: "SubstackComparisonPage",
    title: "Hot Metal vs Substack: which fits how you write?",
    description:
      "Hot Metal talks an idea through with you, researches it, drafts it in your voice and publishes to your blog, LinkedIn and X. Substack is built around newsletters and paid subscriptions. Compare the two.",
    ogTitle: "Hot Metal vs Substack",
    ogDescription:
      "One helps you get the writing done in your voice. The other is built to grow and charge a newsletter audience. See which one you need.",
    sitemapPriority: 0.6,
  },
  {
    path: "/vs/chatgpt",
    outputPath: "vs/chatgpt/index.html",
    component: "ChatGptComparisonPage",
    title: "Hot Metal vs ChatGPT for blogging: from idea to published post",
    description:
      "ChatGPT is a general-purpose AI assistant. Hot Metal is built for blogging: talk an idea through, get research and sources, a draft in your voice, and publishing to your blog, LinkedIn and X. Compare the two.",
    ogTitle: "Hot Metal vs ChatGPT for blogging",
    ogDescription:
      "ChatGPT can write almost anything. Hot Metal is built to take a blog post from a raw idea to published, in your voice, on a schedule.",
    sitemapPriority: 0.6,
  },
  {
    path: "/vs/ghost",
    outputPath: "vs/ghost/index.html",
    component: "GhostComparisonPage",
    title: "Hot Metal vs Ghost: help writing the posts, or a publishing platform?",
    description:
      "Ghost is an open source platform for professional publishers, with websites, newsletters and paid memberships. Hot Metal helps you write the posts: talk an idea through, get research and a draft in your voice, then publish to your blog, LinkedIn and X. Compare the two.",
    ogTitle: "Hot Metal vs Ghost",
    ogDescription:
      "Ghost gives publishers a website, newsletters and memberships. Hot Metal helps you get from a raw idea to a researched post in your voice, published on a schedule.",
    sitemapPriority: 0.6,
  },
  {
    path: "/vs/medium",
    outputPath: "vs/medium/index.html",
    component: "MediumComparisonPage",
    title: "Hot Metal vs Medium for writing and publishing",
    description:
      "Compare writing and publishing on a Hot Metal blog with publishing on Medium. See how drafting, distribution and AI-assisted writing differ.",
    ogTitle: "Hot Metal vs Medium",
    ogDescription:
      "Compare writing for your own Hot Metal blog with publishing for readers on Medium.",
    sitemapPriority: 0.6,
  },
  {
    path: "/vs/typefully",
    outputPath: "vs/typefully/index.html",
    component: "TypefullyComparisonPage",
    title: "Hot Metal vs Typefully: blog posts in your voice, or social scheduling?",
    description:
      "Typefully is an AI-powered social media scheduler for X, LinkedIn, Bluesky and Threads. Hot Metal is built for blogging: talk an idea through, get research and a draft in your voice, and publish to your blog, LinkedIn and X. Compare the two.",
    ogTitle: "Hot Metal vs Typefully",
    ogDescription:
      "Typefully helps you write, schedule and analyze social posts. Hot Metal takes a blog post from a raw idea to published on your blog, LinkedIn and X.",
    sitemapPriority: 0.6,
  },
  {
    path: "/about",
    outputPath: "about/index.html",
    component: "AboutPage",
    title: "About Hot Metal",
    description:
      "Why Hot Metal exists: a place to write and publish consistently, in your own voice.",
    ogTitle: "About Hot Metal",
    ogDescription:
      "Why Hot Metal exists: a place to write and publish consistently, in your own voice.",
    sitemapPriority: 0.5,
  },
  {
    path: "/blog",
    outputPath: "blog/index.html",
    component: "BlogContent",
    title: "Blog: Hot Metal",
    description:
      "Product updates, writing experiments and lessons from building Hot Metal.",
    ogTitle: "The Hot Metal blog",
    ogDescription:
      "Product updates, writing experiments and lessons from building Hot Metal.",
    sitemapPriority: 0.6,
  },
  {
    path: "/analyze",
    outputPath: "analyze/index.html",
    component: "AnalyzePage",
    title: "Free AEO and GEO analysis: Hot Metal",
    description:
      "Enter a page's URL and get a free report by email: 17 AEO and GEO checks on how likely AI answer engines are to cite it.",
    ogTitle: "Free AEO and GEO analysis",
    ogDescription:
      "How likely are AI answer engines to cite your content? Get a free 17-point report by email.",
    sitemapPriority: 0.5,
  },
  {
    path: "/privacy",
    outputPath: "privacy/index.html",
    component: "PrivacyPage",
    title: "Privacy Policy: Hot Metal",
    description:
      "How Hot Metal collects, uses and protects your information.",
    ogTitle: "Hot Metal privacy policy",
    ogDescription: "How Hot Metal collects, uses and protects your information.",
    sitemapPriority: 0.2,
  },
  {
    path: "/terms",
    outputPath: "terms/index.html",
    component: "TermsPage",
    title: "Terms of Service: Hot Metal",
    description: "The terms for using Hot Metal.",
    ogTitle: "Hot Metal terms of service",
    ogDescription: "The terms for using Hot Metal.",
    sitemapPriority: 0.2,
  },
];
