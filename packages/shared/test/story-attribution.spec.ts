import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  HOT_METAL_ORIGIN, STORY_HOST, STORY_ORIGIN, STORY_SIGNUP_URL,
  captureStoryEvent, isStoryPublication, isStorySignupEntry, sanitizeStoryUtms, storyReferrer,
} from '../src/story-attribution'

describe('Hot Metal Story attribution boundaries', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('requires both the exact request hostname and the resolved publication slug', () => {
    expect(isStoryPublication(STORY_HOST, 'hot-metal-story')).toBe(true)
    expect(isStoryPublication(STORY_HOST, 'customer')).toBe(false)
    expect(isStoryPublication('preview.hotmetalapp.com', 'hot-metal-story')).toBe(false)
    expect(isStoryPublication('story.example.test', 'hot-metal-story')).toBe(false)
  })

  it('requires the canonical sign-up entry path, Story referrer and CTA query', () => {
    const signup = new URL(STORY_SIGNUP_URL)
    expect(isStorySignupEntry(signup, STORY_ORIGIN)).toBe(true)
    expect(isStorySignupEntry(signup, '')).toBe(false)
    expect(isStorySignupEntry(signup, 'https://hot-metal-story.hotmetalapp.com.example.test')).toBe(false)
    for (const path of ['/sign-up/', '/sign-up/verify-email-address', '/SIGN-UP', '/sign-in']) {
      expect(isStorySignupEntry(new URL(HOT_METAL_ORIGIN + path + signup.search), STORY_ORIGIN)).toBe(false)
    }
    expect(isStorySignupEntry(new URL('https://preview.hotmetalapp.com/sign-up' + signup.search), STORY_ORIGIN)).toBe(false)
    expect(isStorySignupEntry(new URL('/sign-up', HOT_METAL_ORIGIN), STORY_ORIGIN)).toBe(false)
  })

  it('keeps only campaign labels and strips credentials, paths and parameters from referrers', () => {
    const query = new URLSearchParams('utm_source=newsletter&utm_campaign=run-1&utm_content=cta_A&utm_term=a%40example.test&email=a%40example.test&utm_medium=https%3A%2F%2Fexample.test')
    expect(sanitizeStoryUtms((key) => query.get(key))).toEqual({
      utm_source: 'newsletter',
      utm_campaign: 'run-1',
      utm_content: 'cta_A',
    })
    expect(storyReferrer('https://user:password@ref.example.test/private?email=a#id')).toEqual({
      $referrer: 'https://ref.example.test/',
      $referring_domain: 'ref.example.test',
    })
    expect(storyReferrer('')).toEqual({ $referrer: '$direct', $referring_domain: '$direct' })
  })

  it('sends the anonymous identity and first-touch UTM independently of the page UTM', () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    captureStoryEvent('phc_mock', { id: 'story-id', firstUtms: { utm_campaign: 'first' }, expires: 0 },
      '$pageview', new URL(`${STORY_ORIGIN}/article?email=a#token`), { utm_campaign: 'later' })
    expect(fetch).toHaveBeenCalledOnce()
    const [endpoint, init] = fetch.mock.calls[0]
    expect(endpoint).toBe('https://us.i.posthog.com/i/v0/e/')
    expect(init).toMatchObject({ keepalive: true, referrerPolicy: 'no-referrer', credentials: 'omit' })
    expect(JSON.parse(init.body)).toEqual({
      api_key: 'phc_mock',
      distinct_id: 'story-id',
      event: '$pageview',
      timestamp: expect.any(String),
      properties: {
        utm_campaign: 'later',
        story_first_utm_campaign: 'first',
        analytics_scope: 'story_journey',
        $host: STORY_HOST,
        $pathname: '/article',
        $current_url: `${STORY_ORIGIN}/article`,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    })
  })
})
