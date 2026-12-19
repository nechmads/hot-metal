/**
 * Carries the idea a visitor typed into the marketing page's box through
 * sign-up, so the dashboard composer opens with it filled in.
 *
 * Keep one short-lived entry in this tab. It survives the OAuth redirect and
 * is removed before the dashboard prefills the composer.
 */

const KEY = 'hotmetal:pending-idea'
const MAX_AGE_MS = 30 * 60 * 1000
export const PENDING_IDEA_MAX_LENGTH = 500

type Stored = { text: string; at: number }

export function savePendingIdea(text: string): void {
  const trimmed = text.trim().slice(0, PENDING_IDEA_MAX_LENGTH)
  try {
    if (!trimmed) {
      sessionStorage.removeItem(KEY)
      return
    }
    const value: Stored = { text: trimmed, at: Date.now() }
    sessionStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Storage can be unavailable (private mode, quota); the idea is optional.
  }
}

/** Returns the saved idea once and clears it; null when there is none. */
export function takePendingIdea(now: number = Date.now()): string | null {
  try {
    // Remove ideas left by builds that used shared, persistent storage.
    localStorage.removeItem(KEY)
  } catch {
    // Access to session storage is independent of this cleanup.
  }

  try {
    const raw = sessionStorage.getItem(KEY)
    if (raw === null) return null
    sessionStorage.removeItem(KEY)
    const parsed = JSON.parse(raw) as Partial<Stored>
    if (typeof parsed.text !== 'string' || typeof parsed.at !== 'number') return null
    const age = now - parsed.at
    if (age < 0 || age >= MAX_AGE_MS) return null
    const text = parsed.text.trim().slice(0, PENDING_IDEA_MAX_LENGTH)
    return text || null
  } catch {
    return null
  }
}
