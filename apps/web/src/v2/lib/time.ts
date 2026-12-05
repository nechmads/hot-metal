/**
 * "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", or a
 * short date after a month, for epoch-second timestamps.
 */
export function relativeTime(epochSeconds: number, now = Date.now()): string {
  const minutes = Math.floor(Math.max(0, now - epochSeconds * 1000) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 30) return `${days} days ago`
  return new Date(epochSeconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** "Edited 3 hours ago" style phrasing for epoch-second timestamps. */
export function editedAgo(epochSeconds: number, now = Date.now()): string {
  return `Edited ${relativeTime(epochSeconds, now)}`
}

/**
 * "today at 8:00", "tomorrow at 8:00", or "Monday at 8:00" (within a week).
 * With `timeZone`, the day and time are as seen there (a blog's own zone).
 */
export function upcomingAt(epochSeconds: number, now = new Date(), timeZone?: string): string {
  const when = new Date(epochSeconds * 1000)
  const time = when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone })
  // The calendar day in that zone, as a UTC midnight, so days can be counted.
  const dayOf = (d: Date) => Date.parse(`${d.toLocaleDateString('en-CA', { timeZone })}T00:00:00Z`)
  const days = Math.round((dayOf(when) - dayOf(now)) / 86_400_000)
  if (days <= 0) return `today at ${time}`
  if (days === 1) return `tomorrow at ${time}`
  if (days < 7) return `${when.toLocaleDateString(undefined, { weekday: 'long', timeZone })} at ${time}`
  return `${when.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone })} at ${time}`
}
