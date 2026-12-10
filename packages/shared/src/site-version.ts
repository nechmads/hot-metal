/**
 * Contract between the dispatcher (`apps/publications-web`) and EmDash tenants
 * (`apps/emdash-blog`) for page caching. See docs/emdash-page-caching.md.
 *
 * The dispatcher sets this request header on every request it forwards; tenant
 * responses `Vary` on it, so each tenant's Workers Cache keeps one copy per value.
 */
export const SITE_VERSION_HEADER = 'x-hotmetal-site-version'

/**
 * `<publication.updatedAt>:<hostname>`.
 *
 * - `updatedAt` (DAL, epoch seconds) moves when the publication record changes:
 *   name, logo, accent, template, comments switch. Tenants read those from the
 *   DAL, not EmDash, so no EmDash purge covers them; a new value means a fresh
 *   render on the next visit. Two saves within the same second share a value, so
 *   a page rendered between them can keep the first save's look until it expires.
 * - The Workers Cache key ignores the hostname, but pages embed it (canonical,
 *   feed and sitemap URLs), so the slug host and a custom domain need separate
 *   copies.
 */
export function siteVersionValue(updatedAt: number, hostname: string): string {
  return `${updatedAt}:${hostname.toLowerCase()}`
}
