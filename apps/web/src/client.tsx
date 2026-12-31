import "./styles.css";
import { createRoot } from "react-dom/client";
import App from "./app";
import { Providers } from "@/providers";
import { isStorySignupEntry } from "@hotmetal/shared/story-attribution";
import { clerkAssetOrigin, installClerkAssetFailureMonitor } from "@/lib/clerk-asset-failure";

installClerkAssetFailureMonitor(clerkAssetOrigin(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY));

// Paths without a pre-rendered file are served the home page's HTML (the SPA
// fallback). Its canonical URL and structured data describe the home page, so
// drop them anywhere else rather than tell crawlers this page is the home page.
const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
if (canonical && new URL(canonical.href).pathname !== window.location.pathname) {
  canonical.remove();
  document.querySelectorAll('script[type="application/ld+json"]').forEach((node) => node.remove());
}

if (import.meta.env.VITE_STORY_ANALYTICS_ENABLED === "true"
  && isStorySignupEntry(new URL(window.location.href), document.referrer)) {
  void import("@/lib/story-attribution")
    .then(({ captureStorySignupArrival }) => captureStorySignupArrival())
    .catch(() => { /* Analytics must not interrupt signup. */ });
}

const root = createRoot(document.getElementById("app")!);

root.render(
  <Providers>
    <div className="bg-white text-[#0a0a0a] antialiased transition-colors selection:bg-amber-200 selection:text-amber-900 dark:bg-[#0a0a0a] dark:text-[#fafafa]" style={{ fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif" }}>
      <App />
    </div>
  </Providers>
);
