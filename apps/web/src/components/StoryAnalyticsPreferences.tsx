import { useEffect, useState } from 'react'
import { HOT_METAL_ORIGIN } from '@hotmetal/shared/story-attribution'
import type { StoryConsent } from '@hotmetal/shared/story-attribution'
import { setStoryConsent, storyConsent, storyProjectKey } from '@/lib/story-attribution'

export function StoryAnalyticsPreferences() {
  const [consent, setConsent] = useState<StoryConsent | null>(null)

  useEffect(() => {
    if (!storyProjectKey || window.location.origin !== HOT_METAL_ORIGIN) return
    const refresh = () => setConsent(storyConsent())
    refresh()
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  if (!consent) return null

  return (
    <section id="story-analytics">
      <h3>Hot Metal Story analytics</h3>
      <p role="status">{consent === 'allowed'
        ? 'Story analytics is on for this browser.'
        : 'Story analytics is off for this browser.'}</p>
      {consent !== 'blocked' && (
        <button
          type="button"
          className="btn btn-s sm"
          onClick={() => setConsent(setStoryConsent(consent === 'allowed' ? 'denied' : 'allowed'))}
        >
          {consent === 'allowed' ? 'Turn off Story analytics' : 'Allow Story analytics'}
        </button>
      )}
    </section>
  )
}
