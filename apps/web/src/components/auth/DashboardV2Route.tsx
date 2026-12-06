import { Component, lazy, Suspense, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { useValue } from '@legendapp/state/react'
import { userStore$ } from '@/stores/user-store'

const RELOAD_FLAG = 'hotmetal:v2:chunk-reload'

// sessionStorage can throw (blocked storage); never let that break loading.
function readFlag(): boolean {
  try {
    return sessionStorage.getItem(RELOAD_FLAG) !== null
  } catch {
    return true // can't remember a reload, so don't risk a reload loop
  }
}
function writeFlag(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(RELOAD_FLAG, '1')
    else sessionStorage.removeItem(RELOAD_FLAG)
  } catch {
    // ignore
  }
}

// The whole new dashboard is one lazy chunk: only allow-listed accounts that
// open /v2 ever download it. This file is the only classic code that names it.
const V2App = lazy(() =>
  import('@/v2/V2App').then(
    (module) => {
      writeFlag(false)
      return module
    },
    (error: unknown) => {
      // After a deploy, a tab opened earlier asks for a chunk hash that no
      // longer exists. Reload once to pick up the new build; if it still
      // fails, let the error boundary below show a way back to classic.
      if (!readFlag()) {
        writeFlag(true)
        window.location.reload()
        return new Promise<never>(() => {})
      }
      throw error
    },
  ),
)

class V2LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-base">The new dashboard couldn’t load.</p>
        <div className="flex gap-4 text-sm">
          <button type="button" className="underline" onClick={() => window.location.reload()}>
            Try again
          </button>
          <Link to="/dashboard" className="underline" onClick={() => this.setState({ failed: false })}>
            Back to the classic dashboard
          </Link>
        </div>
      </div>
    )
  }
}

/**
 * Gate for /v2/*. Allow-listed accounts (`dashboardV2` from /api/me) get the
 * new dashboard; everyone else goes to the classic one. Must render inside
 * ProtectedRoute, which loads the current user first.
 */
export function DashboardV2Route() {
  const allowed = useValue(() => userStore$.user.get()?.dashboardV2 === true)
  if (!allowed) return <Navigate to="/dashboard" replace />
  return (
    <V2LoadBoundary>
      <Suspense fallback={null}>
        <V2App />
      </Suspense>
    </V2LoadBoundary>
  )
}
