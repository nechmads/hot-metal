import { SignIn } from '@clerk/react'
import { AuthFormFallback } from '@/components/auth/AuthFormFallback'
import { MarketingLayout } from '@/marketing/MarketingLayout'

export function SignInPage() {
  return (
    <MarketingLayout navOnly>
      <div className="auth">
        <SignIn
          routing="path"
          path="/sign-in"
          signUpUrl="/sign-up"
          fallback={<AuthFormFallback path="/sign-in" />}
        />
      </div>
    </MarketingLayout>
  )
}
