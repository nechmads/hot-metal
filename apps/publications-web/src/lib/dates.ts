/**
 * Post dates from the SonicJS CMS come in two shapes. `publishedAt` is an ISO
 * string, but `createdAt` and `updatedAt` are Unix seconds as digit strings
 * (cms-admin's `String(row.created_at)`), which `new Date()` can't read. A post
 * without `publishedAt` therefore had only unreadable dates, and
 * `toISOString()` on one throws, which Astro turned into an empty 404 for the
 * whole Atom feed and sitemap.
 */

/** Below this, a number is taken as seconds; at or above it, as milliseconds (year 2001 in ms). */
const MS_THRESHOLD = 1e12;

/** Reads an ISO string or a Unix timestamp (seconds or ms, number or digit string). Null if unreadable. */
export function parsePostDate(value: string | number | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  let date: Date;
  if (typeof value === 'number' || /^\d+$/.test(value.trim())) {
    const n = Number(value);
    date = new Date(n < MS_THRESHOLD ? n * 1000 : n);
  } else {
    if (value.trim() === '') return null;
    date = new Date(value);
  }
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The first of `values` that reads as a date, or null. */
export function firstPostDate(...values: Array<string | number | null | undefined>): Date | null {
  for (const value of values) {
    const date = parsePostDate(value);
    if (date) return date;
  }
  return null;
}

/** ISO 8601 for the first readable value, for meta tags and JSON-LD; undefined if none. */
export function postDateIso(...values: Array<string | number | null | undefined>): string | undefined {
  return firstPostDate(...values)?.toISOString();
}
