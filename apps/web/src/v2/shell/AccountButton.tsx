import { UserButton } from '@clerk/react'

/**
 * The account menu (profile, sign out) for phones. The rail carries it on
 * wider screens, but phones swap the rail for a bottom tab bar without it, so
 * the pages that lead to account things (Home, Settings) show this instead.
 * Hidden by CSS above the phone breakpoint.
 */
export function AccountButton() {
  return (
    <span className="acct-sm">
      <UserButton />
    </span>
  )
}
