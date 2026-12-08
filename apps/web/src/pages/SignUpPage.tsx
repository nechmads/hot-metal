import { SignUp } from '@clerk/react'
import { useSearchParams } from 'react-router'
import { MarketingLayout } from '@/marketing/MarketingLayout'

export function SignUpPage() {
  const [searchParams] = useSearchParams()
  const redirectUrl = searchParams.get('redirect_url')

  return (
    <MarketingLayout navOnly>
      <div className="auth">
        <SignUp
          routing="path"
          path="/sign-up"
          signInUrl="/sign-in"
          {...(redirectUrl ? { forceRedirectUrl: redirectUrl } : {})}
        />
      </div>
    </MarketingLayout>
  )
}
