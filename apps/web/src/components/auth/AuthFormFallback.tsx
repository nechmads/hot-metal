import { useEffect, useLayoutEffect, useState } from 'react'
import { useLocation } from 'react-router'

const LOAD_TIMEOUT_MS = 15_000
const RETRY_DELAY_MS = 750
const RETRY_COOLDOWN_MS = 60_000

function isClerkAsset(source: unknown): boolean {
  return typeof source === 'string' && /\/@clerk\/(?:clerk-js|ui)(?:@|\/)/.test(source)
}

function isClerkChunkError(error: unknown): boolean {
  return typeof error === 'object' && error !== null &&
    'name' in error && error.name === 'ChunkLoadError' &&
    'request' in error && isClerkAsset(error.request)
}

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
  const [failure, setFailure] = useState<'asset' | 'timeout' | null>(null)

  useLayoutEffect(() => {
    const assetFailed = () => setFailure((current) => current ?? 'asset')
    const onError = (event: Event) => {
      // Script request errors don't bubble. Clerk's nested React root can also
      // report an async chunk error independently of Hot Metal's React tree.
      if (event.target instanceof HTMLScriptElement && isClerkAsset(event.target.src)) assetFailed()
      else if (event instanceof ErrorEvent && isClerkChunkError(event.error)) assetFailed()
    }
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isClerkChunkError(event.reason)) assetFailed()
    }

    window.addEventListener('error', onError, true)
    window.addEventListener('unhandledrejection', onRejection)
    const timeout = window.setTimeout(() => setFailure((current) => current ?? 'timeout'), LOAD_TIMEOUT_MS)

    return () => {
      window.removeEventListener('error', onError, true)
      window.removeEventListener('unhandledrejection', onRejection)
      window.clearTimeout(timeout)
    }
  }, [])

  useEffect(() => {
    // Callbacks and verification steps can carry one-time state. Leave a
    // reload there to the visitor, and avoid retrying a merely slow network.
    if (failure !== 'asset' || (pathname !== path && pathname !== `${path}/`)) return
    const retry = window.setTimeout(() => {
      if (claimAutomaticRetry(path)) window.location.reload()
    }, RETRY_DELAY_MS)
    return () => window.clearTimeout(retry)
  }, [failure, path, pathname])

  if (!failure) return <p role="status">Loading the account form…</p>

  return (
    <div className="surf state-card">
      <h2 role="alert">The account form couldn’t load.</h2>
      <button type="button" className="btn btn-p" onClick={() => window.location.reload()}>
        Try again
      </button>
    </div>
  )
}
