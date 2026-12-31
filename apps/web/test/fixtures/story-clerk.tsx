import { createContext, useContext, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'

const fixtureUser = {
  id: 'user_far88_fixture',
  primaryEmailAddress: { emailAddress: 'reader@example.test' },
  firstName: 'Fixture',
  lastName: 'Reader',
  createdAt: new Date('2026-12-30T10:00:00Z'),
}

const AuthContext = createContext({ isSignedIn: false, setSignedIn: (_value: boolean) => {} })

export function ClerkProvider({ children }: { children: ReactNode }) {
  const [isSignedIn, setSignedIn] = useState(false)
  return <AuthContext.Provider value={{ isSignedIn, setSignedIn }}>{children}</AuthContext.Provider>
}

export function useUser() {
  const { isSignedIn } = useContext(AuthContext)
  return { isLoaded: true, isSignedIn, user: isSignedIn ? fixtureUser : null }
}

export function SignUp({ path, routing, signInUrl, forceRedirectUrl }: {
  path: string
  routing: string
  signInUrl: string
  forceRedirectUrl?: string
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { isSignedIn, setSignedIn } = useContext(AuthContext)
  return (
    <div data-testid="fixture-clerk-signup" data-path={path} data-routing={routing}
      data-sign-in={signInUrl} data-redirect={forceRedirectUrl}>
      {isSignedIn ? (
        <button onClick={() => navigate('/about')}>Fixture continue signed in</button>
      ) : pathname === path ? (
        <button onClick={() => navigate(path + '/verify-email-address')}>Fixture open verification</button>
      ) : (
        <button onClick={() => setSignedIn(true)}>Fixture verify email</button>
      )}
    </div>
  )
}

// Other surfaces import these exports but aren't part of this fixture's auth flow.
export const SignIn = () => null
export const UserButton = () => null
export const Waitlist = () => null
export const RedirectToSignIn = () => null
export const Show = () => null
export function useAuth() {
  throw new Error('Unexpected protected-route auth in the Story fixture')
}
export function useClerk() {
  throw new Error('Unexpected Clerk control call in the Story fixture')
}
