import { Waitlist } from '@clerk/react'
import { MarketingLayout } from '@/marketing/MarketingLayout'

export function WaitlistPage() {
  return (
    <MarketingLayout navOnly>
      <div className="pg">
        <header className="pg-head">
          <h1>Join the waitlist</h1>
          <p className="sub">Get early access and help shape Hot Metal.</p>
        </header>
        <div className="auth">
          <Waitlist signInUrl="/sign-in" />
        </div>
      </div>
    </MarketingLayout>
  )
}
