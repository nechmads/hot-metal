/** "Edited 3 hours ago" style phrasing for epoch-second timestamps. */
export function editedAgo(epochSeconds: number, now = Date.now()): string {
  const minutes = Math.floor(Math.max(0, now - epochSeconds * 1000) / 60_000)
  if (minutes < 1) return 'Edited just now'
  if (minutes < 60) return `Edited ${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Edited ${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Edited yesterday'
  if (days < 30) return `Edited ${days} days ago`
  return `Edited ${new Date(epochSeconds * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
}

/** "today at 8:00", "tomorrow at 8:00", or "Monday at 8:00" (within a week). */
export function upcomingAt(epochSeconds: number, now = new Date()): string {
  const when = new Date(epochSeconds * 1000)
  const time = when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((startOf(when) - startOf(now)) / 86_400_000)
  if (days <= 0) return `today at ${time}`
  if (days === 1) return `tomorrow at ${time}`
  if (days < 7) return `${when.toLocaleDateString(undefined, { weekday: 'long' })} at ${time}`
  return `${when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} at ${time}`
}
