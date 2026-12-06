/**
 * The scope switcher's choice ("All blogs" or one blog), remembered per user
 * in localStorage so it survives reloads. A stored blog that no longer exists
 * falls back to "All blogs".
 */
export type Scope = 'all' | string

const key = (userId: string) => `hotmetal:v2:scope:${userId}`

export function readScope(userId: string, publicationIds: readonly string[]): Scope {
  try {
    const stored = localStorage.getItem(key(userId))
    return stored && publicationIds.includes(stored) ? stored : 'all'
  } catch {
    return 'all'
  }
}

export function writeScope(userId: string, scope: Scope): void {
  try {
    if (scope === 'all') localStorage.removeItem(key(userId))
    else localStorage.setItem(key(userId), scope)
  } catch {
    // Private mode or storage full: the choice just isn't remembered.
  }
}
