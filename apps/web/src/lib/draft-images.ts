/** An image in a draft's Markdown: `![alt](url)` or `![alt](url "title")`. */
export interface DraftImage {
  alt: string
  /** The address, with Markdown's backslash escapes and angle brackets removed. */
  url: string
  /** The image exactly as the draft writes it. */
  markdown: string
}

// CommonMark-ish, as far as drafts need: backslash escapes in the alt and the
// URL (the editor writes `(` in a URL as `\(`), a URL in <angle brackets>, one
// level of balanced parentheses in a bare URL, and an optional title.
const ALT = String.raw`\[((?:\\.|[^\]\\])*)\]`
const URL_PART = String.raw`(?:<([^>\n]+)>|((?:\\.|\([^\s()]*\)|[^\s()\\])+))`
const TITLE = String.raw`(?:\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^)\\])*\)))?`
const IMAGE = new RegExp(String.raw`!${ALT}\(\s*${URL_PART}${TITLE}\s*\)`, 'g')

/** A URL as written in Markdown, the way it compares: no escapes, no angle brackets. */
export function normalizeImageUrl(url: string): string {
  return url.trim().replace(/^<(.*)>$/, '$1').replace(/\\(.)/g, '$1')
}

/** The images in a draft, in order. */
export function draftImages(markdown: string): DraftImage[] {
  return Array.from(markdown.matchAll(IMAGE), (m) => ({
    alt: m[1].replace(/\\(.)/g, '$1'),
    url: normalizeImageUrl(m[2] ?? m[3]),
    markdown: m[0],
  }))
}

/**
 * Images in `before` whose URL is nowhere in `after`. The writing partner
 * rewrites the whole draft on every save, so an image it leaves out is gone
 * from the new version; this is how a save notices it.
 */
export function droppedImages(before: string, after: string): DraftImage[] {
  const kept = new Set(draftImages(after).map((i) => i.url))
  const seen = new Set<string>()
  return draftImages(before).filter((i) => {
    if (kept.has(i.url) || seen.has(i.url)) return false
    seen.add(i.url)
    return true
  })
}
