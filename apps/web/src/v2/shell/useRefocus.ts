import { useCallback, useEffect, useState } from 'react'

/**
 * For a dialog whose opener goes away (a Disconnect that becomes Connect, a
 * revoked key): call `refocus(find)` as it closes. Once the dialog has
 * unmounted and handed focus back (to the page, since the opener is gone),
 * focus moves to what `find` returns. Focus that landed somewhere real is left alone.
 */
export function useRefocus() {
  const [find, setFind] = useState<(() => HTMLElement | null | undefined) | null>(null)
  useEffect(() => {
    if (!find) return
    setFind(null)
    const at = document.activeElement
    if (at && at !== document.body && at.isConnected && !at.matches('.v2 main')) return
    find()?.focus({ preventScroll: true })
  }, [find])
  return useCallback((next: () => HTMLElement | null | undefined) => setFind(() => next), [])
}
