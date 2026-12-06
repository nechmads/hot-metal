let locks = 0
let saved = { overflow: '', paddingRight: '' }

/**
 * Stops the page behind a modal from scrolling. Modals can overlap (a dialog
 * closing as the start-a-blog flow opens), so the page scrolls again only
 * once every lock is released. Where scrollbars always show, the scrollbar's
 * width is kept as padding so the page doesn't shift sideways. Returns the
 * release function.
 */
export function lockScroll(): () => void {
  const root = document.documentElement
  if (locks++ === 0) {
    saved = { overflow: root.style.overflow, paddingRight: root.style.paddingRight }
    const scrollbar = window.innerWidth - root.clientWidth
    root.style.overflow = 'hidden'
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`
  }
  let released = false
  return () => {
    if (released) return
    released = true
    if (--locks === 0) {
      root.style.overflow = saved.overflow
      root.style.paddingRight = saved.paddingRight
    }
  }
}

/**
 * Gives focus back to what had it before a modal opened, unless something
 * else has taken it since (another modal that opened over this one). When
 * that is gone (it was in a dialog that closed), the page's main area gets it,
 * so the keyboard doesn't start over from the top of the page.
 */
export function restoreFocus(opener: HTMLElement | null) {
  const at = document.activeElement
  if (at && at !== document.body && at.isConnected) return
  if (opener?.isConnected && opener !== document.body) {
    opener.focus({ preventScroll: true })
    // A disabled or hidden opener doesn't take it.
    if (document.activeElement === opener) return
  }
  document.querySelector<HTMLElement>('.v2 main')?.focus({ preventScroll: true })
}
