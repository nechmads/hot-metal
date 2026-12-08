import { SignIn } from '@clerk/react'
import { MarketingLayout } from '@/marketing/MarketingLayout'

export function SignInPage() {
  return (
    <MarketingLayout navOnly>
      <div className="auth">
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" />
      </div>
    </MarketingLayout>
  )
}
