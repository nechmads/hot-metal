export const STORY_HOST = 'hot-metal-story.hotmetalapp.com'
export const STORY_ORIGIN = `https://${STORY_HOST}`
export const HOT_METAL_ORIGIN = 'https://hotmetalapp.com'
export const STORY_BRIDGE_PATH = '/story-analytics'
export const STORY_MESSAGE = 'hotmetal-story-analytics'
export const STORY_SIGNUP_PATH = '/sign-up'
export const STORY_SIGNUP_URL = `${HOT_METAL_ORIGIN}${STORY_SIGNUP_PATH}?utm_source=blog&utm_medium=quill&utm_campaign=hm-20261216-dogfood-blog`

export function isStoryPublication(hostname: string, publicationSlug: string): boolean {
  return hostname === STORY_HOST && publicationSlug === 'hot-metal-story'
}

const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const
export type StoryUtms = Partial<Record<typeof utmKeys[number], string>>
type EventProperties = Record<string, string | boolean>
export type StoryConsent = 'unset' | 'allowed' | 'denied' | 'blocked'

export interface StoryVisit {
  id: string
  firstUtms: StoryUtms
  expires: number
}

export function sanitizeStoryUtms(get: (key: typeof utmKeys[number]) => unknown): StoryUtms {
  const utms: StoryUtms = {}
  for (const key of utmKeys) {
    const value = get(key)
    // Campaign labels only. Omit email-like, URL-like and free-form input.
    if (typeof value === 'string' && /^[a-z0-9][a-z0-9_+-]{0,99}$/i.test(value)) utms[key] = value
  }
  return utms
}

export function storyReferrer(value: string): { $referrer: string; $referring_domain: string } {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      return { $referrer: `${url.origin}/`, $referring_domain: url.hostname }
    }
  } catch { /* Empty or invalid referrer. */ }
  return { $referrer: '$direct', $referring_domain: '$direct' }
}

const ctaUtms = new URL(STORY_SIGNUP_URL).searchParams
function isStorySignupDestination(url: URL): boolean {
  return url.origin === HOT_METAL_ORIGIN
    && url.pathname === STORY_SIGNUP_PATH
    && ['utm_source', 'utm_medium', 'utm_campaign'].every((key) => url.searchParams.get(key) === ctaUtms.get(key))
}

export function isStorySignupEntry(url: URL, referrer: string): boolean {
  return isStorySignupDestination(url) && storyReferrer(referrer).$referrer === `${STORY_ORIGIN}/`
}

export function firstTouchProperties(visit: StoryVisit): EventProperties {
  return Object.fromEntries(Object.entries(visit.firstUtms).map(([key, value]) => [`story_first_${key}`, value]))
}

export function captureStoryEvent(
  key: string,
  visit: StoryVisit,
  event: '$pageview' | 'story_signup_cta_clicked' | 'story_signup_arrived',
  url: URL,
  properties: EventProperties,
): void {
  const body = JSON.stringify({
    api_key: key,
    distinct_id: visit.id,
    event,
    timestamp: new Date().toISOString(),
    properties: {
      ...properties,
      ...firstTouchProperties(visit),
      analytics_scope: 'story_journey',
      $host: url.hostname,
      $pathname: url.pathname,
      $current_url: url.origin + url.pathname,
      $process_person_profile: false,
      $geoip_disable: true,
    },
  })

  // Keep the lightweight request alive while a CTA navigates away.
  void fetch('https://us.i.posthog.com/i/v0/e/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    keepalive: true,
    body,
  }).catch(() => { /* Analytics delivery must not affect navigation. */ })
}
