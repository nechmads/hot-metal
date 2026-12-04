/**
 * Who may open the new dashboard at `/v2` before switch day.
 *
 * `DASHBOARD_V2_ALLOWLIST` is a Worker secret: a comma- or whitespace-separated
 * list of Clerk user IDs (`user_…`) and/or email addresses. It is a secret, not
 * a var, so the addresses never land in `wrangler.jsonc`. When it is unset or
 * empty nobody gets access, which is the safe default.
 *
 * This only decides whether the dashboard shows the v2 pages. Every API the v2
 * pages call is still authorized per request, exactly as for classic.
 */
export function isDashboardV2Allowed(
  allowlist: string | undefined,
  identity: { userId: string; email?: string | null },
): boolean {
  if (!allowlist) return false
  const entries = allowlist.split(/[\s,]+/).filter(Boolean)
  // Clerk user IDs are case-sensitive; email addresses are compared without case.
  if (entries.includes(identity.userId)) return true
  const email = identity.email?.trim().toLowerCase()
  return !!email && entries.some((entry) => entry.toLowerCase() === email)
}
