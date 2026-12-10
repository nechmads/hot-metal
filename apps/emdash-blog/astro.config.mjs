import cloudflare from "@astrojs/cloudflare";
import { cacheCloudflare } from "@astrojs/cloudflare/cache";
import react from "@astrojs/react";
import { d1, r2, sandbox } from "@emdash-cms/cloudflare";
import { formsPlugin } from "@emdash-cms/plugin-forms";
import webhookNotifier from "@emdash-cms/plugin-webhook-notifier";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, fontProviders } from "astro/config";
import emdash from "emdash/astro";

export default defineConfig({
	output: "server",
	adapter: cloudflare(),
	// Route caching through the tenant's own Workers Cache (enabled per tenant by
	// the `cache` block in wrangler.jsonc, which the release bundle carries to the
	// provisioner). Pages opt in one by one via `cachePublicPage()`; everything
	// else gets `Cloudflare-CDN-Cache-Control: no-store` from the adapter. EmDash
	// purges by tag when content changes. See docs/emdash-page-caching.md.
	cache: {
		provider: cacheCloudflare(),
	},
	image: {
		layout: "constrained",
		responsiveStyles: true,
	},
	// Tailwind v4 powers our Hot Metal publication templates (starter/editorial/
	// bold). Each template's theme.css does `@import "tailwindcss"`; only our
	// BaseLayouts import those, so Tailwind never leaks into the EmDash admin SPA.
	vite: {
		plugins: [tailwindcss()],
	},
	integrations: [
		react(),
		emdash({
			// `coalesce` batches the reads a request issues together into one D1
			// round trip. Without it a session runs them one at a time and EmDash
			// skips its settings/menus/taxonomy preload. Experimental upstream, but
			// EmDash's own Cloudflare templates enable it.
			database: d1({ binding: "DB", session: "auto", coalesce: true }),
			// Nobody opens a tenant's admin, so the daily npm version check (which
			// only feeds an admin banner) is wasted outbound traffic per tenant.
			updateCheck: false,
			storage: r2({ binding: "MEDIA" }),
			plugins: [formsPlugin()],
			sandboxed: [webhookNotifier],
			sandboxRunner: sandbox(),
		}),
	],
	fonts: [
		{
			provider: fontProviders.google(),
			name: "Inter",
			cssVariable: "--font-sans",
			weights: [400, 500, 600, 700],
			fallbacks: ["sans-serif"],
		},
		{
			provider: fontProviders.google(),
			name: "JetBrains Mono",
			cssVariable: "--font-mono",
			weights: [400, 500],
			fallbacks: ["monospace"],
		},
	],
	devToolbar: { enabled: false },
});
