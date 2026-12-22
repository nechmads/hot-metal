# Marketing site

The public pages of `hotmetalapp.com` (everything outside `/dashboard`) live in `apps/web`. They are pre-rendered to static HTML at build time, so search engines and AI crawlers see the full content.

## Positioning

- Headline: **The best way to write and publish in your own voice.**
- Secondary line: **The blogging platform for the AI era.** It is the home page's `<title>` and its closing heading.
- The site is written for the person writing, not for the agent. The home page has one short "Agents ready" section (MCP connector, Agents API, agent skill) that links to the full `/ai-agents` page; companies get `/companies`.
- Copy rules the design follows:
  - no small text above a heading (no eyebrows or kickers);
  - never "partner" or "writing partner": say Hot Metal;
  - amber is the one scarce accent.

The approved design ("One Box", December 2026) is kept as static prototypes in `design-prototypes/marketing-2026-12-08/03-one-box/`, with the design rationale in its `DESIGN.md`.

## Pages

| Path | Component | Notes |
|---|---|---|
| `/` | `src/marketing/HomePage.tsx` | Hero idea box, "How Hot Metal helps you write", Autopilot ("Blog with consistency"), audience, Talk, voice, blog looks, agents ready, companies teaser, plans, FAQ. The walkthrough plays on its own; picking a step or the play/pause button over its frame pauses it |
| `/companies` | `src/marketing/CompaniesPage.tsx` | Many blogs, Autopilot per blog, API / MCP / RSS |
| `/ai-agents` | `src/marketing/AgentsPage.tsx` | MCP connector first, then what agents can do, the five Agents API calls from idea to published post, use cases, importing an archive, safety (scoped connectors, plan limits, signed webhooks), and links to the OpenAPI spec, llms.txt and the agent skill |
| `/faq` | `src/pages/FaqPage.tsx` | Rewritten for V2 (blogs, stories, voices, Autopilot, Talk). Every answer was checked against the dashboard code and `packages/shared/src/tiers.ts`; the pre-render turns the questions into FAQPage structured data |
| `/vs/substack`, `/vs/chatgpt`, `/vs/ghost`, `/vs/medium`, `/vs/typefully` | `src/marketing/ComparisonPage.tsx` | Comparison pages with pre-rendered tables and FAQs. Ghost, Medium and Typefully use their own `vs-<competitor>` campaigns with `utm_source=vs` and `utm_medium=organic` on the header and page CTAs. Substack and ChatGPT retain the original shared campaign |
| `/pricing`, `/about`, `/blog`, `/analyze`, `/privacy`, `/terms`, sign-in, sign-up | `src/pages/*` | Same shell and tokens, original content (sign-in and sign-up are not pre-rendered) |

- **The shell:** every public page renders inside `MarketingLayout` (skip link, sticky nav, `<main id="main">`, footer).
- **Styling:**
  - All styles are in `src/marketing/marketing.css`, scoped under the `.mk` root class.
  - Home-only rules sit under `.mk-home`, and the other pages' rules under `.mk-sub`.
  - Keyframes use an `mk-` prefix, so nothing leaks into the dashboard.
- **Loading the CSS:** `app.tsx` imports the stylesheet, not the pages, because the pre-render script runs the pages under Node, which cannot import CSS.
- **Fonts** are self-hosted from `public/fonts/v2/`, shared with the dashboard: Bricolage Grotesque (display), Geist (UI), Literata (the writer's words) and JetBrains Mono (code on the agents page).

## The idea box hand-off

Submitting the home page's box (or pressing Talk) opens a sign-up sheet that quotes the idea back.

1. "Create your free account" saves the idea in the current tab's first-party session storage and goes to `/sign-up`. The entry survives a Google redirect back through `/sign-up/sso-callback`, and an email + password sign-up whose email is verified with a code, in that tab; it expires after 30 minutes. Email *link* verification would open a new tab and lose it, so Clerk must use verification codes ([auth.md](auth.md)).
2. A signed-in visitor skips the sheet and goes straight to `/dashboard` with the same hand-off.
3. The dashboard composer (`src/v2/pages/Composer.tsx`) removes the entry when it prefills the editable topic. Selecting "Start writing" starts the writing session with that topic. An empty prompt clears any pending idea.
4. The hand-off keeps prompt text out of URLs and analytics payloads. The home textarea, signup quote, and dashboard textarea are excluded from PostHog replay.

## Pre-rendering and SEO

`pnpm build` runs `vite build` and then `scripts/prerender.tsx`, which renders each page in `scripts/prerender-config.ts` with `renderToString` + `StaticRouter` and writes it into `dist/client/`.

**What each page gets:**
- title, description and a canonical URL;
- Open Graph and X tags, using the 1200x630 share image `public/images/og-hotmetal.png`;
- an `llms.txt` alternate link;
- preloads for the two headline fonts;
- JSON-LD with Organization and WebSite on every page, SoftwareApplication with the plan offers on the home page, and an FAQPage built from the page's rendered `<details>` questions, so it always matches the visible answers.

**What the build checks:**
- It fails unless every pre-rendered page has exactly one `<h1>`.
- It fails if a configured page's component is missing.

**What it writes:** `dist/client/sitemap.xml`, from the same page list.

**The blog index:** The marketing Worker uses the `PUBLICATIONS_WEB` service binding to read `https://hot-metal-story.hotmetalapp.com/rss`. Story’s hostname matches the publications Worker’s same-zone wildcard route, so the binding invokes its existing feed handler with the Story URL. The marketing Worker accepts canonical HTTPS article links on that host and takes up to 50 posts from a response of at most 512 KiB. The initial `/blog` cards, embedded data, and `/blog-posts.json` use one validated snapshot per Cloudflare cache location. After five minutes, requests keep serving that snapshot while the Worker refreshes it in the background with a five-second feed timeout. One refresh runs at a time per isolate, and failures pause upstream retries for 30 seconds at that cache location. The last successful snapshot expires 24 hours after it was fetched. The Worker serves the build snapshot during a cold refresh or once the last successful snapshot expires.

Each marketing build also fetches and validates the feed, with the checked-in RSS fixture as its build-time fallback. To build reproducibly without network access to the feed, run `HOTMETAL_BLOG_OFFLINE=1 pnpm --filter @hotmetal/web build`.

**Story post signup:** The legacy publication renderer shows the campaign signup link on article pages only when the request hostname and resolved publication slug match Hot Metal Story. The CTA is rendered separately from the article body and RSS. The story subdomain publishes its own sitemap and advertises it in `robots.txt`.

**URLs without a trailing slash:** `wrangler.jsonc` sets `assets.html_handling` to `drop-trailing-slash`. Each pre-rendered `<page>/index.html` is therefore served at `/page`, and `/page/` redirects there. This matches the canonical tags, the sitemap and every link. With the default (`auto-trailing-slash`), each canonical would point at a 307.

**The SPA fallback:** paths such as `/sign-in` and `/dashboard` use the pre-rendered home page's HTML. `src/client.tsx` removes that page's canonical link and JSON-LD when the canonical differs from the current path. Requests under `/vs/` reach the Worker first. The Worker passes the comparison URLs and their trailing-slash variants to the asset binding and returns HTTP 404 for other paths in that prefix.

**Static files in `public/`:**
- `robots.txt`: allows the site, blocks the dashboard, auth pages and API, and points to the sitemap.
- `llms.txt`: the human-first product summary for AI search and assistants.
- `.well-known/llms.txt`: the detailed reference for assistants and agents (MCP, Agents API).

**Adding a public page:**
1. Add the component.
2. Add its route in `app.tsx`.
3. Add an entry to `prerender-config.ts`.
4. Add the component to the map in `prerender.tsx`.
5. For a comparison page, add the path to the `/vs/` allowlist in `src/server.ts`.

**Rendering on the client:** the client mounts with `createRoot`, not `hydrateRoot`, so it replaces the pre-rendered page on load. The marketing components therefore:
- skip the hero's entrance animation on that first client render;
- show already-visible reveal elements immediately;
- carry over any text typed into the pre-rendered idea box.

## Running locally

- Marketing pages only: `pnpm --filter @hotmetal/web dev`. This needs `apps/web/.env` and `.dev.vars`.
- With the dashboard, to test the idea hand-off: `CLOUDFLARE_ACCOUNT_ID=… STACK=true pnpm --filter @hotmetal/web dev` on port 5173, after `pnpm dal:migrate:local`.
