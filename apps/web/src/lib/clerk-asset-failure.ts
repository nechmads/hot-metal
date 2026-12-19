// Watch before ClerkProvider renders: its loader can fail while the visitor is
// still on the homepage, before an auth form mounts its fallback.
const failedPaths = new Set<string>()
const subscribers = new Set<() => void>()
let installed = false

export function clerkAssetOrigin(publishableKey: string | undefined): string | null {
  const encoded = publishableKey?.match(/^pk_(?:test|live)_([A-Za-z0-9+/]+={0,2})$/)?.[1]
  if (!encoded) return null
  try {
    // Clerk keys encode their frontend host followed by a sentinel dollar sign.
    const host = atob(encoded).match(/^([a-z0-9.-]+)\$$/i)?.[1]
    return host ? new URL(`https://${host}`).origin : null
  } catch {
    return null
  }
}

export function clerkAssetPath(source: unknown, trustedOrigin: string): string | null {
  if (typeof source !== 'string') return null
  try {
    const url = new URL(source)
    if (url.origin !== trustedOrigin || url.username || url.password) return null
    return /\/@clerk\/(?:clerk-js|ui)(?:@|\/)/.test(url.pathname) ? url.pathname : null
  } catch {
    return null
  }
}

export function hasClerkAssetFailure(): boolean {
  return failedPaths.size > 0
}

export function subscribeToClerkAssetFailure(listener: () => void): () => void {
  subscribers.add(listener)
  return () => { subscribers.delete(listener) }
}

export function installClerkAssetFailureMonitor(trustedOrigin: string | null): void {
  if (!trustedOrigin || installed) return
  installed = true

  const record = (source: unknown, failed: boolean) => {
    const path = clerkAssetPath(source, trustedOrigin)
    if (!path) return
    const before = hasClerkAssetFailure()
    if (failed) failedPaths.add(path)
    else failedPaths.delete(path)
    if (before !== hasClerkAssetFailure()) subscribers.forEach((listener) => listener())
  }

  const recordChunkError = (error: unknown) => {
    if (typeof error === 'object' && error !== null &&
        'name' in error && error.name === 'ChunkLoadError' && 'request' in error) {
      record(error.request, true)
    }
  }

  // Script request errors and load events do not bubble. A successful retry
  // of the same script clears its earlier failure before another form visits.
  window.addEventListener('error', (event) => {
    if (event.target instanceof HTMLScriptElement) record(event.target.src, true)
    else if (event instanceof ErrorEvent) recordChunkError(event.error)
  }, true)
  document.addEventListener('load', (event) => {
    if (event.target instanceof HTMLScriptElement) record(event.target.src, false)
  }, true)
  window.addEventListener('unhandledrejection', (event) => recordChunkError(event.reason))
}
