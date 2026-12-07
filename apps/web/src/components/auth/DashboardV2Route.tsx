import { Component, lazy, Suspense, type ReactNode } from 'react'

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

// The whole dashboard is one lazy chunk, so visitors to the public site never
// download it.
const V2App = lazy(() =>
  import('@/v2/V2App').then(
    (module) => {
      writeFlag(false)
      return module
    },
    (error: unknown) => {
      // After a deploy, a tab opened earlier asks for a chunk hash that no
      // longer exists. Reload once to pick up the new build; if it still
      // fails, let the error boundary below offer another try.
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
        <p className="text-base">The dashboard couldn’t load.</p>
        <button type="button" className="text-sm underline" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    )
  }
}

/** The dashboard at /dashboard/*. Renders inside ProtectedRoute, which loads the current user first. */
export function DashboardV2Route() {
  return (
    <V2LoadBoundary>
      <Suspense fallback={null}>
        <V2App />
      </Suspense>
    </V2LoadBoundary>
  )
}
