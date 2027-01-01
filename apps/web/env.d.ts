declare namespace Cloudflare {
	interface Env {
    ASSETS: Fetcher;
    PUBLICATIONS_WEB: Fetcher;
    MCP_ENABLED?: string;
    MCP_PUBLIC_URL?: string;
    MCP_ISSUER?: string;
    MCP_CONSENT_SECRET?: string;
    VISION_SIGNUP: DurableObjectNamespace<import('./src/agent/vision-signup').VisionSignup>;
    VISION_WEBHOOK_URL?: string;
    VISION_WEBHOOK_SECRET?: string;
    OAUTH_KV: KVNamespace;
    MCP_RATE_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
    IMAGE_RATE_LIMITER: { limit(options: { key: string }): Promise<{ success: boolean }> };
    // One per writer: the exact daily cap on image generation requests.
    IMAGE_QUOTA: DurableObjectNamespace<import('./src/agent/image-quota').ImageQuota>;
    TALK_QUOTA: DurableObjectNamespace<import('./src/agent/image-quota').TalkQuota>;
    GENERATION_WORKFLOW: Workflow<import('./src/jobs/generation').GenerationWorkflowParams>;

		DAL: import('@hotmetal/data-layer').DataLayerApi;
		// Content-scout service binding + HTTP fallback
		CONTENT_SCOUT: Fetcher;
		CONTENT_SCOUT_URL: string;
		SCOUT_API_KEY: string;
		// Alexander research API
		ALEXANDER_API_URL: string;
		ALEXANDER_API_KEY: string;
		// Clerk auth
		CLERK_PUBLISHABLE_KEY: string;
		CLERK_ISSUER: string;
		// Durable Object — one WriterAgent instance per writing session
		WRITER_AGENT: DurableObjectNamespace<import('./src/agent/writer-agent').WriterAgent>;
		// fal.ai API key (story images, Seedream 5.0 Pro)
		FAL_API_KEY: string;
		// R2 bucket (generated images)
		IMAGE_BUCKET: R2Bucket;
		// Public image base URL (production: https://images.hotmetalapp.com, empty for dev)
		IMAGE_BASE_URL?: string;
		// Anthropic API key (AI drafting, SEO, hooks)
		ANTHROPIC_API_KEY: string;
		// OpenAI API key for Talk (GPT-Live voice conversations). Unset turns Talk off.
		OPENAI_API_KEY?: string;
		// Who may use Talk while it is a prototype: Clerk user IDs and/or emails.
		TALK_ALLOWLIST?: string;
		// CMS admin (publishing)
		CMS_URL: string;
		CMS_API_KEY: string;
		// Publisher service binding (feed regeneration)
		PUBLISHER: Fetcher;
		PUBLISHER_API_KEY: string;
		// Service-to-service auth (content-scout auto-write)
		INTERNAL_API_KEY: string;
		// Clerk webhook verification (Svix signing secret)
		CLERK_WEBHOOK_SECRET: string;
		// Resend email API
		RESEND_API_KEY: string;
		// Email to receive waitlist notifications
		NOTIFICATION_EMAIL: string;
		// Paddle billing
		PADDLE_API_KEY: string;
		PADDLE_WEBHOOK_SECRET: string;
		PADDLE_ENVIRONMENT: string;
		// Wilson LLM usage tracking
		WILSON_API_URL?: string;
		WILSON_API_KEY?: string;
		// Axiom structured logging
		AXIOM_TOKEN?: string;
		AXIOM_DATASET?: string;
		// Notifications service binding (welcome email, etc.)
		NOTIFICATIONS: {
			sendWelcomeNotification(params: { userId: string; userEmail: string; userName: string }): Promise<void>;
		};
		// Cold Email Council service binding (reviews through the API and assistants)
		COLD_EMAILS: import('@hotmetal/shared').ColdEmailCouncil;
		// Content Analyzer service binding (public analysis)
		CONTENT_ANALYZER: Fetcher;
		// Cloudflare for SaaS — Custom Hostnames API
		CF_ZONE_ID: string;
		CF_API_TOKEN: string;
		CF_CNAME_TARGET: string;
		CF_DCV_DELEGATION_HOST?: string;
	}
}
interface Env extends Cloudflare.Env {}
