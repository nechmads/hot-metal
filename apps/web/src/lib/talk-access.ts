/**
 * Who may use Talk (live voice with the writing partner).
 *
 * `TALK_ALLOWLIST` is a var in `wrangler.jsonc`: `*` for everyone, or a comma-
 * or whitespace-separated list of Clerk user IDs (`user_…`) and/or email
 * addresses.
 * Talk also needs `OPENAI_API_KEY`. Either one unset means nobody, the safe
 * default. Every Talk request is still authorized against the story as usual.
 */
export function isTalkAllowed(
  env: { TALK_ALLOWLIST?: string; OPENAI_API_KEY?: string },
  identity: { userId: string; email?: string | null },
): boolean {
  if (!env.OPENAI_API_KEY || !env.TALK_ALLOWLIST) return false
  const entries = env.TALK_ALLOWLIST.split(/[\s,]+/).filter(Boolean)
  // `*` opens Talk to everyone; unsetting the secret is the kill switch.
  if (entries.includes('*')) return true
  // Clerk user IDs are case-sensitive; email addresses are compared without case.
  if (entries.includes(identity.userId)) return true
  const email = identity.email?.trim().toLowerCase()
  return !!email && entries.some((entry) => entry.toLowerCase() === email)
}

/** Set by the Worker on its request to the story's agent: the writer's per-call allowance, in minutes, from their plan. */
export const TALK_MINUTES_HEADER = 'x-talk-max-minutes'
