import { captureStoryEvent, isStorySignupEntry, sanitizeStoryUtms, storyReferrer } from '@hotmetal/shared/story-attribution'
import type { StoryConsent, StoryUtms, StoryVisit } from '@hotmetal/shared/story-attribution'

export const STORY_CONSENT_KEY = 'hotmetal:story-analytics:consent'
export const STORY_VISIT_KEY = 'hotmetal:story-analytics:visit'
const VISIT_TTL_MS = 30 * 24 * 60 * 60 * 1000
const projectKey = typeof window === 'undefined' ? undefined : import.meta.env.VITE_PUBLIC_POSTHOG_KEY
export const storyProjectKey = typeof window !== 'undefined' && import.meta.env.VITE_STORY_ANALYTICS_ENABLED === 'true'
  ? projectKey || undefined
  : undefined

export function storyConsent(): StoryConsent {
  try {
    // Honor browser signals and the existing PostHog project's own opt-out.
    const postHogOptOutKey = `__ph_opt_in_out_${projectKey}`
    if (('globalPrivacyControl' in navigator && navigator.globalPrivacyControl === true)
      || navigator.doNotTrack === '1'
      || localStorage.getItem(postHogOptOutKey) === '0'
      || document.cookie.split(';').some((cookie) => cookie.trim() === `${postHogOptOutKey}=0`)) {
      return 'blocked'
    }
    const stored = localStorage.getItem(STORY_CONSENT_KEY)
    return stored === 'allowed' || stored === 'denied' ? stored : 'unset'
  } catch {
    return 'blocked'
  }
}

export function setStoryConsent(choice: 'allowed' | 'denied'): StoryConsent {
  try {
    if (choice === 'denied') localStorage.removeItem(STORY_VISIT_KEY)
    localStorage.setItem(STORY_CONSENT_KEY, choice)
  } catch {
    return 'blocked'
  }
  return storyConsent()
}

function readVisit(): StoryVisit | undefined {
  try {
    const visit = JSON.parse(localStorage.getItem(STORY_VISIT_KEY) ?? 'null')
    if (!visit || typeof visit.id !== 'string'
      || !/^[a-f0-9-]{36}$/.test(visit.id)
      || typeof visit.expires !== 'number' || visit.expires <= Date.now()
      || !visit.firstUtms || typeof visit.firstUtms !== 'object') return
    return { id: visit.id, expires: visit.expires, firstUtms: sanitizeStoryUtms((key) => visit.firstUtms[key]) }
  } catch { /* Storage unavailable or state invalid. */ }
}

export function startStoryVisit(firstUtms: StoryUtms): StoryVisit | undefined {
  if (storyConsent() !== 'allowed') return
  const existing = readVisit()
  if (existing) return existing
  try {
    const visit = { id: crypto.randomUUID(), firstUtms, expires: Date.now() + VISIT_TTL_MS }
    localStorage.setItem(STORY_VISIT_KEY, JSON.stringify(visit))
    return visit
  } catch { /* When storage is unavailable, omit the unjoinable journey. */ }
}

let arrivalCaptured = false

export function captureStorySignupArrival(): void {
  const url = new URL(location.href)
  if (!storyProjectKey || arrivalCaptured || !isStorySignupEntry(url, document.referrer)
    || performance.getEntriesByType('navigation').some((navigation) => (
      (navigation as PerformanceNavigationTiming).type !== 'navigate'
    )) || storyConsent() !== 'allowed') return

  const visit = readVisit()
  if (!visit) return
  arrivalCaptured = true
  captureStoryEvent(storyProjectKey, visit, 'story_signup_arrived', url, {
    ...visit.firstUtms,
    ...storyReferrer(document.referrer),
  })
}
