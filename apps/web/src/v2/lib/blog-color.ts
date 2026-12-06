/**
 * Blogs have no stored colour yet, so v2 derives one. Each blog starts from a
 * hash of its ID; if an older blog of the same user already has that colour,
 * it steps to the next free one. Blogs are assigned oldest first, so adding a
 * blog never recolours an existing one, and up to eight blogs never share one.
 */
const PALETTE = ['#D97706', '#9F1D12', '#334155', '#0F766E', '#6D28D9', '#BE185D', '#1D4ED8', '#4D7C0F']

function hashOf(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0
  return Math.abs(hash)
}

export function assignBlogColors(pubs: readonly { id: string; createdAt: number }[]): Map<string, string> {
  const colors = new Map<string, string>()
  const used = new Set<string>()
  const oldestFirst = [...pubs].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  for (const pub of oldestFirst) {
    const start = hashOf(pub.id) % PALETTE.length
    // With more blogs than colours, repeats are unavoidable: keep the hashed one.
    let color = PALETTE[start]
    for (let step = 0; step < PALETTE.length; step++) {
      const candidate = PALETTE[(start + step) % PALETTE.length]
      if (!used.has(candidate)) {
        color = candidate
        break
      }
    }
    used.add(color)
    colors.set(pub.id, color)
  }
  return colors
}

export const FALLBACK_BLOG_COLOR = PALETTE[2]
