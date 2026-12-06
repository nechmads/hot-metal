import type { PublicationConfig } from '@/lib/types'

type BlogAddress = Pick<PublicationConfig, 'slug' | 'customDomain' | 'domainStatus'>

/** Where a blog is served: its own domain once that is live, else `<slug>.hotmetalapp.com`. */
export function blogHost(pub: BlogAddress): string {
  return pub.customDomain && pub.domainStatus === 'active' ? pub.customDomain : `${pub.slug}.hotmetalapp.com`
}

/** A post's public address. Both blog frontends serve posts at `/<slug>`. */
export function postUrl(pub: BlogAddress, postSlug: string): string {
  return `https://${blogHost(pub)}/${postSlug}`
}

/** True when the blog can take a post now. EmDash blogs can't until their site is set up. */
export function blogReady(pub: Pick<PublicationConfig, 'cmsProvider' | 'cmsProvisioningStatus'>): boolean {
  return pub.cmsProvider !== 'emdash' || pub.cmsProvisioningStatus === 'ready'
}

/** The address part of a post URL, as the server accepts it: lowercase words joined by hyphens. */
export const POST_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** A post address from a title; empty when the title has no Latin letters or digits. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '')
}
