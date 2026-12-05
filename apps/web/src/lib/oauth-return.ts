/**
 * LinkedIn and X always send the writer back to the classic `/settings` page
 * (the publisher builds that address; the OAuth state carries no return path).
 * A v2 page that starts a connection remembers itself here, and classic
 * settings forwards the result to it.
 */
const KEY = 'hm:oauth-return'
/** A remembered page is only used for a connection started this recently. */
const FRESH_MS = 15 * 60_000

interface Remembered {
  path: string
  at: number
}

/** Remember where to come back to after the provider's sign-in. */
export function rememberOAuthReturn(path: string, now = Date.now()): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ path, at: now } satisfies Remembered))
  } catch {
    // Private mode or storage full: the writer lands on classic settings instead.
  }
}

/**
 * Where classic settings should forward an OAuth result (`?connected=` or
 * `?error=`), with the result kept in the query; null to handle it in place.
 * Only v2 pages are ever a target.
 */
export function oauthReturnFor(search: URLSearchParams, now = Date.now()): string | null {
  if (!search.has('connected') && !search.has('error')) return null
  let saved: Partial<Remembered> | null = null
  try {
    saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
  if (!saved || typeof saved.path !== 'string' || typeof saved.at !== 'number') return null
  if (now - saved.at > FRESH_MS || now < saved.at) return null
  // A v2 path, optionally with a section (`/v2/settings#sharing`). On switch
  // day (V2_BASE '') classic /settings is gone and this hop with it.
  const m = /^(\/v2\/[\w/-]*)(#[\w-]+)?$/.exec(saved.path)
  if (!m) return null
  return `${m[1]}?${search.toString()}${m[2] ?? ''}`
}

/** The result arrived: later visits to classic settings stay there. */
export function forgetOAuthReturn(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing to forget.
  }
}
