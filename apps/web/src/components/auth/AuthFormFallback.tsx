import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'
import { hasClerkAssetFailure, subscribeToClerkAssetFailure } from '@/lib/clerk-asset-failure'

const LOAD_TIMEOUT_MS = 15_000
const RETRY_DELAY_MS = 750
const RETRY_COOLDOWN_MS = 60_000

function claimAutomaticRetry(path: string): boolean {
  try {
    const key = `hotmetal:clerk-retry:${path}`
    const now = Date.now()
    const previous = sessionStorage.getItem(key)
    if (previous !== null && now - Number(previous) < RETRY_COOLDOWN_MS) return false
    sessionStorage.setItem(key, String(now))
    return true
  } catch {
    // Without a guard across reloads, leave retries to the visitor.
    return false
  }
}

/** Clerk renders this only until its separately mounted auth form is ready. */
export function AuthFormFallback({ path }: { path: '/sign-in' | '/sign-up' }) {
  const { pathname } = useLocation()
  const failedAsset = useSyncExternalStore(subscribeToClerkAssetFailure, hasClerkAssetFailure, () => false)
  const [timedOut, setTimedOut] = useState(false)

  useEffect(() => {
    const timeout = window.setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS)
    return () => window.clearTimeout(timeout)
  }, [])

  useEffect(() => {
    // Callbacks and verification steps can carry one-time state. Leave a
    // reload there to the visitor, and avoid retrying a merely slow network.
    if (!failedAsset || timedOut || (pathname !== path && pathname !== `${path}/`)) return
    const retry = window.setTimeout(() => {
      if (hasClerkAssetFailure() && claimAutomaticRetry(path)) window.location.reload()
    }, RETRY_DELAY_MS)
    return () => window.clearTimeout(retry)
  }, [failedAsset, timedOut, path, pathname])

  if (!failedAsset && !timedOut) return <p role="status">Loading the account form…</p>

  return (
    <div className="surf state-card">
      <h2 role="alert">The account form couldn’t load.</h2>
      <button type="button" className="btn btn-p" onClick={() => window.location.reload()}>
        Try again
      </button>
    </div>
  )
}
