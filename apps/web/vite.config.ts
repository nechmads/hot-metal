import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

// When STACK=true, start bound services as auxiliary workers in the same dev session.
// Usage: STACK=true pnpm dev:web  (or use root `pnpm dev:stack`)
const auxiliaryWorkers = process.env.STACK
  ? [
      { configPath: "../../services/data-layer/wrangler.jsonc" },
      { configPath: "../../services/content-scout/wrangler.jsonc" },
      { configPath: "../../services/publisher/wrangler.jsonc" },
      { configPath: "../../services/content-analyzer/wrangler.jsonc" },
      { configPath: "../../services/notifications/wrangler.jsonc" },
      { configPath: "../cold-emails/wrangler.jsonc" },
    ]
  : [];

export default defineConfig({
  server: { port: 5173, allowedHosts: true },
  plugins: [
    cloudflare({
      persistState: { path: "../../.wrangler/shared-state" },
      auxiliaryWorkers,
    }),
    react(),
    tailwindcss(),
  ],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: {
            app: path.resolve(import.meta.dirname, "index.html"),
            storyAnalytics: path.resolve(import.meta.dirname, "story-analytics/index.html"),
          },
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    // Force a single copy of React in the bundle. Workspace packages consumed as
    // source (e.g. @hotmetal/analytics) can otherwise pull their own React via a
    // devDependency, producing two React instances and a null hook dispatcher
    // ("Cannot read properties of null (reading 'useContext')").
    dedupe: ["react", "react-dom"],
  },
});
