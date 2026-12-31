import {
  HOT_METAL_ORIGIN, STORY_BRIDGE_PATH, STORY_MESSAGE, STORY_ORIGIN, STORY_SIGNUP_URL,
  captureStoryEvent, sanitizeStoryUtms, storyReferrer,
} from '@hotmetal/shared/story-attribution'
import type { StoryVisit } from '@hotmetal/shared/story-attribution'

const bridgeUrl = HOT_METAL_ORIGIN + STORY_BRIDGE_PATH
let previousStoryUrl: string | undefined
let bridgeReady: Promise<boolean> | undefined
let swapping = false

document.addEventListener('astro:before-swap', () => { swapping = true })
document.addEventListener('astro:after-swap', () => { swapping = false })

function hasConsentBridge(): Promise<boolean> {
  // An older apex build could serve the normal SPA fallback for this path.
  // Verify the dedicated document before embedding it in a reader's page.
  bridgeReady ??= fetch(bridgeUrl, { method: 'HEAD', credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then((response) => response.ok && response.headers.get('X-Hot-Metal-Story-Bridge') === '1')
    .catch(() => false)
  return bridgeReady
}

class StoryAnalyticsElement extends HTMLElement {
  private disconnect?: () => void

  connectedCallback(): void {
    if (location.origin !== STORY_ORIGIN) return
    const listeners = new AbortController()
    this.disconnect = () => listeners.abort()
    // Astro inserts the new element before it updates the address bar.
    if (swapping) {
      document.addEventListener('astro:after-swap', () => this.start(listeners.signal), {
        once: true,
        signal: listeners.signal,
      })
    } else {
      this.start(listeners.signal)
    }
  }

  private start(signal: AbortSignal): void {
    const url = new URL(location.href)
    const utms = sanitizeStoryUtms((name) => url.searchParams.get(name))
    const referral = storyReferrer(previousStoryUrl ?? document.referrer)
    previousStoryUrl = url.href
    const frame = document.createElement('iframe')
    let session: { visit: StoryVisit; key: string } | undefined
    let viewed = false

    const send = (action: string, params?: { utms: typeof utms }) => {
      frame.contentWindow?.postMessage({ channel: STORY_MESSAGE, action, ...params }, HOT_METAL_ORIGIN)
    }

    window.addEventListener('message', (event) => {
      if (event.origin !== HOT_METAL_ORIGIN || event.source !== frame.contentWindow
        || event.data?.channel !== STORY_MESSAGE) return
      const { consent, key, visit } = event.data
      if (consent) {
        this.hidden = consent === 'blocked'
        for (const button of this.querySelectorAll<HTMLButtonElement>('button')) {
          button.hidden = (consent === 'allowed') !== button.hasAttribute('data-allowed')
            || (consent === 'denied' && button.dataset.storyConsent === 'deny')
        }
        const prompt = this.querySelector('p')
        if (prompt) {
          prompt.hidden = consent === 'allowed'
          prompt.textContent = consent === 'denied'
            ? 'Story analytics is off.'
            : 'Allow anonymous analytics for Hot Metal Story and its sign-up link?'
        }
        if (consent === 'allowed') send('visit', { utms })
        else session = undefined
      } else if (visit && typeof key === 'string') {
        session = { visit, key }
        if (viewed) return
        viewed = true
        captureStoryEvent(key, visit, '$pageview', url, { ...utms, ...referral })
      }
    }, { signal })

    this.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button[data-story-consent]')
      if (!button) return
      if (button.dataset.storyConsent === 'deny') session = undefined
      send(button.dataset.storyConsent ?? '')
    }, { signal })

    const captureClick = (event: MouseEvent) => {
      if (!session || session.visit.expires <= Date.now() || event.defaultPrevented) return
      const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-story-signup]')
      if (link?.href !== STORY_SIGNUP_URL) return
      captureStoryEvent(session.key, session.visit, 'story_signup_cta_clicked', url, {
        ...session.visit.firstUtms,
        article_path: url.pathname,
      })
    }
    document.addEventListener('click', captureClick, { signal })
    document.addEventListener('auxclick', (event) => {
      if (event.button === 1) captureClick(event)
    }, { signal })

    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        session = undefined
        send('state')
      }
    }, { signal })

    frame.hidden = true
    frame.title = 'Hot Metal Story analytics settings'
    frame.referrerPolicy = 'no-referrer'
    frame.addEventListener('load', () => send('state'), { signal })
    frame.src = bridgeUrl
    void hasConsentBridge().then((ready) => {
      if (ready && !signal.aborted) this.appendChild(frame)
    })
    signal.addEventListener('abort', () => frame.remove(), { once: true })
  }

  disconnectedCallback(): void {
    this.disconnect?.()
    this.disconnect = undefined
  }
}

if (!customElements.get('hotmetal-story-analytics')) {
  customElements.define('hotmetal-story-analytics', StoryAnalyticsElement)
}
