import { useCallback } from 'react'
import { useClerk } from '@clerk/react'
import { McpConsentPage } from '@/pages/McpConsentPage'

/**
 * The assistant-connection consent page, with "Use a different account" wired
 * to Clerk. Signing out lands back on this same /connect/mcp URL, where
 * ProtectedRoute sends the signed-out visitor to sign-in and then returns them
 * here, the same path a visitor who was never signed in takes.
 */
export function McpConsentRoute() {
  const { signOut } = useClerk()
  const switchAccount = useCallback(
    () => signOut({ redirectUrl: window.location.href }),
    [signOut],
  )
  return <McpConsentPage onSwitchAccount={switchAccount} />
}
