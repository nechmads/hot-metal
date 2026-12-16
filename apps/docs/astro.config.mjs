import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  output: 'static',
  integrations: [mdx()],
  // Pages from the classic dashboard docs, kept so old links still land somewhere useful.
  redirects: {
    '/getting-started/dashboard': '/getting-started/home',
    '/getting-started/onboarding-checklist': '/getting-started/quick-start',
    '/publications/creating-a-publication': '/blogs/starting-a-blog',
    '/publications/settings': '/blogs/settings',
    '/publications/topics': '/ideas/autopilot',
    '/publications/scout-scheduling': '/ideas/autopilot',
    '/publications/comments': '/blogs/comments',
    '/publications/rss-feeds': '/blogs/feeds',
    '/publications/custom-domains': '/blogs/custom-domains',
    '/content-scout/how-it-works': '/ideas/ideas',
    '/content-scout/browsing-ideas': '/ideas/ideas',
    '/content-scout/idea-actions': '/ideas/ideas',
    '/writing/sessions': '/writing/writing-a-story',
    '/writing/workspace': '/writing/writing-a-story',
    '/writing/chat-panel': '/writing/writing-a-story',
    '/writing/draft-editor': '/writing/editing-and-feedback',
    '/writing/writing-styles': '/voice/voice',
    '/publishing/publish-to-blog': '/publishing/publish',
    '/publishing/editing-posts': '/publishing/update-live-post',
    '/publishing/social-linkedin': '/publishing/linkedin-and-x',
    '/publishing/social-twitter': '/publishing/linkedin-and-x',
    '/settings/social-connections': '/publishing/linkedin-and-x',
    '/settings/notifications': '/settings/emails',
  },
  server: { port: 4323 },
  vite: {
    // Vite 8 (rolldown) requires resolve.tsconfigPaths to be set explicitly;
    // without it, @tailwindcss/vite's build-time resolver throws
    // "Missing field `tsconfigPaths` on BindingViteResolvePluginConfig".
    // Enabling native tsconfig path resolution populates the field.
    // (The SSR Astro apps get this implicitly via the Cloudflare adapter.)
    resolve: {
      tsconfigPaths: true,
    },
    plugins: [tailwindcss()],
  },
});
