import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { stagger } from '../../lib/stagger'
import { AccountButton } from '../../shell/AccountButton'
import { ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { ApiKeysCard } from './ApiKeysCard'
import { AssistantsCard } from './AssistantsCard'
import { EmailsCard } from './EmailsCard'
import { PlanCard } from './PlanCard'
import { SharingCard } from './SharingCard'
import { WebhookSecretCard } from './WebhookSecretCard'

/** Account settings: plan, sharing, emails, assistants, API keys. A blog's own settings live with the blog. */
export function SettingsPage() {
  const { hash } = useLocation()

  // Links can point at a section (`#sharing`).
  useEffect(() => {
    if (!hash) return
    const frame = window.requestAnimationFrame(() => {
      // Section ids are plain words; no decoding (a malformed escape would throw).
      const target = document.getElementById(hash.slice(1))
      const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      target?.scrollIntoView({ block: 'start', behavior: quick ? 'auto' : 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [hash])

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
        <AccountButton />
      </div>
      <div className="page enter">
        <div className="narrow">
          <div className="ph st" style={stagger(0)}>
            <div>
              <h1>Settings</h1>
              <p>Your plan, where posts get shared, and what can reach your account.</p>
            </div>
          </div>

          <section aria-labelledby="set-plan" className="st" style={stagger(1)}>
            <div className="sec">
              <h2 id="set-plan">Plan</h2>
            </div>
            <PlanCard />
          </section>

          <section id="sharing" aria-labelledby="set-sharing" className="st anchor" style={stagger(2)}>
            <div className="sec">
              <h2 id="set-sharing">Sharing</h2>
            </div>
            <SharingCard />
          </section>

          <section id="emails" aria-labelledby="set-emails" className="st anchor" style={stagger(3)}>
            <div className="sec">
              <h2 id="set-emails">Emails</h2>
            </div>
            <EmailsCard />
          </section>

          <section id="assistants" aria-labelledby="set-assistants" className="st anchor" style={stagger(4)}>
            <div className="sec">
              <h2 id="set-assistants">Assistants</h2>
            </div>
            <AssistantsCard />
          </section>

          <section id="api-keys" aria-labelledby="set-keys" className="st anchor" style={stagger(5)}>
            <div className="sec">
              <h2 id="set-keys">API keys</h2>
            </div>
            <ApiKeysCard />
            <WebhookSecretCard />
          </section>
        </div>
      </div>
    </>
  )
}
