/** Public routes the templates link to from the EmDash blog. */

/** The search results page (`src/pages/search.astro`). */
export const SEARCH_PATH = '/search';

/** Symbols that carry meaning in tag names ("C#" is not "C++"), spelled out before collapsing. */
const SPELLED_SYMBOLS: Record<string, string> = { '#': ' sharp ', '+': ' plus ', '&': ' and ' };

/**
 * URL slug for a tag or topic label: lowercase, accents dropped, every run of
 * other characters turned into one hyphen ("Quantum Computing" -> "quantum-computing").
 * Letters and digits in any script are kept, so non-Latin labels still get a
 * readable slug, and `#`, `+`, `&` are spelled out ("C#" -> "c-sharp",
 * "C++" -> "c-plus-plus").
 *
 * A label with no letters or digits at all ("@", "!!!") gets `t-` plus a short
 * hash of its text. Raw symbols would not survive the URL: Astro leaves
 * reserved characters like `%23` encoded in route params, so the page could
 * never match them back to the label.
 *
 * Labels that differ only in case or spacing share a page, which is the point:
 * "AI" and "ai" are one subject.
 */
export function tagSlug(label: string): string {
  const slug = label
    .replace(/[#+&]/g, (symbol) => SPELLED_SYMBOLS[symbol])
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `t-${fnv1a(label.trim())}`;
}

/** 32-bit FNV-1a of the text, base 36: short, stable, URL-safe. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Path of a tag's page (`src/pages/tag/[tag].astro`). */
export function tagPath(label: string): string {
  return `/tag/${encodeURIComponent(tagSlug(label))}`;
}
