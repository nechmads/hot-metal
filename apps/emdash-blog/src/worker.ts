// Worker entry: EmDash's class-based entrypoint (Astro's fetch handler plus
// EmDash's scheduled() handler, which the Cron Trigger in wrangler.jsonc drives).
// The class form is what EmDash requires with the Workers Cache: it lets a
// scheduled run purge cached pages through the default entrypoint. PluginBridge is
// the sandbox Durable Object, re-exported here so its binding resolves.
export { EmDashWorker as default, PluginBridge } from "@emdash-cms/cloudflare/worker";
