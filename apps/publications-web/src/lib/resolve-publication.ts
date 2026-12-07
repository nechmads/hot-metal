import type { Publication } from '@hotmetal/data-layer'
import type { DataLayerApi } from '@hotmetal/data-layer'

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export interface ResolveResult {
  publication: Publication
  /** When set, the caller should 301 redirect to this URL instead of rendering. */
  redirectTo?: string
}

/**
 * Resolves a publication from the incoming request.
 *
 * Resolution order:
 * 1. Subdomain: <slug>.hotmetalapp.com → lookup by slug
 * 2. Custom domain: myblog.com → lookup by custom_domain (active only)
 * 3. Local dev: X-Publication-Slug header or DEV_PUBLICATION_SLUG env var
 *
 * When a subdomain request matches a publication that has an active custom domain,
 * returns a redirectTo URL so the caller can 301 redirect GET requests.
 */
export async function resolvePublication(
  request: Request,
  dal: DataLayerApi,
  devSlug?: string,
): Promise<ResolveResult | null> {
  const url = new URL(request.url)
  const hostname = url.hostname

  // 1. Try subdomain resolution (existing path)
  const slug = extractSlug(request, devSlug)
  if (slug && SLUG_PATTERN.test(slug)) {
    const pub = await dal.getPublicationBySlug(slug)
    if (!pub) return null

    // If this publication has an active custom domain, signal a redirect
    if (pub.customDomain && pub.domainStatus === 'active' && !isLocalDev(hostname)) {
      const redirectTo = `https://${pub.customDomain}${url.pathname}${url.search}`
      return { publication: pub, redirectTo }
    }

    return { publication: pub }
  }

  // 2. Try custom domain resolution. Deliberately uncached, like the subdomain
  // path above: the publication record drives branding and EmDash routing, so a
  // cached copy would serve stale themes/status after every edit. The lookup is
  // a single indexed D1 read (custom_domain is UNIQUE).
  if (!isLocalDev(hostname) && !hostname.endsWith('.hotmetalapp.com')) {
    const pub = await dal.getPublicationByCustomDomain(hostname)
    if (pub) return { publication: pub }
  }

  return null
}

/**
 * Returns the canonical base URL for a publication.
 * Uses custom domain when active, falls back to subdomain.
 */
export function getCanonicalBase(publication: Publication, baseDomain = 'hotmetalapp.com'): string {
  if (publication.customDomain && publication.domainStatus === 'active') {
    return `https://${publication.customDomain}`
  }
  return `https://${publication.slug}.${baseDomain}`
}

function isLocalDev(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.startsWith('localhost:')
}

function extractSlug(request: Request, devSlug?: string): string | null {
  const url = new URL(request.url)
  const hostname = url.hostname

  // Production: extract from subdomain (exact match: <slug>.hotmetalapp.com)
  if (hostname.endsWith('.hotmetalapp.com')) {
    const parts = hostname.split('.')
    if (parts.length === 3 && parts[1] === 'hotmetalapp' && parts[2] === 'com') {
      const subdomain = parts[0]
      if (subdomain && subdomain !== 'www') {
        return subdomain
      }
    }
    return null
  }

  // Local dev fallbacks only
  if (!isLocalDev(hostname)) return null

  const headerSlug = request.headers.get('X-Publication-Slug')
  if (headerSlug) return headerSlug

  if (devSlug) return devSlug

  return null
}
