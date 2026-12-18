import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { MarketingFooter } from './MarketingFooter'
import { MarketingNav } from './MarketingNav'
import {
  IS_CLIENT,
  MarketingContext,
  cx,
  endPrerenderedPaint,
  isPrerenderedPaint,
  useReducedMotion,
} from './hooks'

type MarketingLayoutProps = {
  /** `home` turns on the home page's rules; every other page is `sub`. */
  variant?: 'home' | 'sub'
  /** Sign-in and sign-up show only the nav, without the footer. */
  navOnly?: boolean
  /** Campaign destination for the shared navigation's sign-up CTA. */
  signupUrl?: string
  children: ReactNode
}

/**
 * The frame every public page shares: skip link, sticky nav, `<main id="main">`
 * and the footer, inside the `.mk` root that scopes marketing.css.
 *
 * The stylesheet itself is imported by app.tsx, not here: the pre-render script
 * imports these pages under Node, which cannot load a .css import.
 */
export function MarketingLayout({ variant = 'sub', navOnly = false, signupUrl, children }: MarketingLayoutProps) {
  const reducedMotion = useReducedMotion()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [prerendered] = useState(isPrerenderedPaint)
  const [mountKey] = useState(location.key)
  const context = useMemo(() => ({ prerendered }), [prerendered])

  useEffect(() => endPrerenderedPaint(), [])

  // Arriving with a hash (/#how from another page) jumps to that section once
  // the page has laid out; a hash link on the same page glides there. A plain
  // push to a new page starts at the top (the router keeps the old scroll).
  useEffect(() => {
    const arriving = location.key === mountKey
    const id = decodeURIComponent(location.hash.slice(1))
    if (!id) {
      if (arriving && navigationType !== 'POP') window.scrollTo(0, 0)
      return
    }
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({
        behavior: arriving || reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      })
    })
    return () => cancelAnimationFrame(frame)
    // Keyed on the navigation itself, so re-clicking the same hash link scrolls again.
  }, [location.key])

  // In-page links (#api) glide instead of jumping. The skip link keeps the
  // browser default so focus really moves to the content.
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element).closest('a[href^="#"]')
    if (!a || a.classList.contains('skip')) return
    const href = a.getAttribute('href') ?? ''
    const target = href.length > 1 ? document.getElementById(href.slice(1)) : null
    if (!target) return
    e.preventDefault()
    target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
    history.replaceState(history.state, '', href)
  }

  return (
    <MarketingContext.Provider value={context}>
      <div
        className={cx(
          'mk',
          variant === 'home' ? 'mk-home' : 'mk-sub',
          IS_CLIENT && 'mk-js',
          prerendered && 'mk-norise',
        )}
        onClick={onClick}
      >
        <a className="skip" href="#main">Skip to content</a>
        <MarketingNav signupUrl={signupUrl} />
        <main id="main" tabIndex={-1}>{children}</main>
        {navOnly ? null : <MarketingFooter />}
      </div>
    </MarketingContext.Provider>
  )
}
