import { HOT_METAL_ORIGIN, STORY_MESSAGE, STORY_ORIGIN, sanitizeStoryUtms } from '@hotmetal/shared/story-attribution'
import type { StoryConsent } from '@hotmetal/shared/story-attribution'
import { STORY_CONSENT_KEY, setStoryConsent, startStoryVisit, storyConsent, storyProjectKey } from './lib/story-attribution'

if (storyProjectKey && location.origin === HOT_METAL_ORIGIN && window.parent !== window) {
  const key = storyProjectKey
  const sendConsent = (consent: StoryConsent = storyConsent()) => {
    window.parent.postMessage({ channel: STORY_MESSAGE, consent }, STORY_ORIGIN)
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== STORY_ORIGIN || event.source !== window.parent || event.data?.channel !== STORY_MESSAGE) return
    const { action, utms } = event.data
    if (action === 'visit') {
      const visit = startStoryVisit(sanitizeStoryUtms((name) => utms?.[name]))
      if (visit) window.parent.postMessage({ channel: STORY_MESSAGE, visit, key }, STORY_ORIGIN)
      else sendConsent('blocked')
    } else if (action === 'state') {
      sendConsent()
    } else if (action === 'allow' || action === 'deny') {
      sendConsent(setStoryConsent(action === 'allow' ? 'allowed' : 'denied'))
    }
  })

  window.addEventListener('storage', (event) => {
    if (event.key === STORY_CONSENT_KEY || event.key === null) sendConsent()
  })
}
