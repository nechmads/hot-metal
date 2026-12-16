# Hot Metal user docs

The public help site at https://docs.hotmetalapp.com. Static Astro + MDX, served as Workers static assets.

```bash
pnpm --filter @hotmetal/docs dev        # http://localhost:4323
pnpm --filter @hotmetal/docs build
pnpm --filter @hotmetal/docs typecheck
pnpm --filter @hotmetal/docs deploy     # build + wrangler deploy
```

## Where things live

- Pages: `src/content/docs/<section>/<page>.mdx`. The URL is the file path (`blogs/custom-domains.mdx` → `/blogs/custom-domains`). Frontmatter needs `title`, `description`, `section` and `order`.
- Sidebar and previous/next order: `src/lib/navigation.ts`. A page that isn't listed there still builds but can't be reached from the sidebar.
- The layout prints the page title, so pages start with their first paragraph, not a `# Title`.
- Callouts: `import Callout from '../../../components/Callout.astro';` then `<Callout type="note|tip|info|warning">…</Callout>`.
- Old URLs: when a page moves or goes away, add a redirect in `astro.config.mjs` so links from emails, search results and the app keep working.

## Keeping it true

The docs describe the dashboard in `apps/web/src/v2/` (internal notes in `docs/dashboard-v2.md`), the blogs in `apps/emdash-blog/`, and plan limits in `packages/shared/src/tiers.ts`. Use the labels the app shows, in bold, and check limits against `tiers.ts` rather than the pricing page.

- When a dashboard flow or label changes, update the page that describes it.
- When MCP permissions, tools or the consent page change, update `assistants/connect.mdx` and `assistants/what-assistants-can-do.mdx`. The app links to `/assistants/connect` from Settings > Assistants (`MCP_SETUP_GUIDE_URL` in `apps/web/src/lib/mcp-onboarding.ts`).
- When the Agents API changes, update `api/overview.mdx` and `api/reference.mdx`.

Steps for other products (Claude and ChatGPT connector menus) change without notice. Keep them short, and link to the vendor's own help page.
