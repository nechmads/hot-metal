/**
 * Carries the idea a visitor typed into the marketing page's box through
 * sign-up, so the dashboard composer opens with it filled in.
 *
 * Browser-only: localStorage, one entry, read once. An idea older than a day is
 * dropped (the visitor has moved on), and a failed storage call never breaks
 * the page, since this is a convenience, not data the user would miss.
 */

const KEY = 'hotmetal:pending-idea'
const MAX_AGE_MS = 24 * 60 * 60 * 1000
export const PENDING_IDEA_MAX_LENGTH = 500

type Stored = { text: string; at: number }

export function savePendingIdea(text: string): void {
  const trimmed = text.trim().slice(0, PENDING_IDEA_MAX_LENGTH)
  try {
    if (!trimmed) {
      localStorage.removeItem(KEY)
      return
    }
    const value: Stored = { text: trimmed, at: Date.now() }
    localStorage.setItem(KEY, JSON.stringify(value))
  } catch {
    // Storage can be unavailable (private mode, quota); the idea is optional.
  }
}

/** Returns the saved idea once and clears it; null when there is none. */
export function takePendingIdea(now: number = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw === null) return null
    localStorage.removeItem(KEY)
    const parsed = JSON.parse(raw) as Partial<Stored>
    if (typeof parsed.text !== 'string' || typeof parsed.at !== 'number') return null
    if (now - parsed.at > MAX_AGE_MS) return null
    const text = parsed.text.trim().slice(0, PENDING_IDEA_MAX_LENGTH)
    return text || null
  } catch {
    return null
  }
}
