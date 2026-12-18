import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useIsSignedIn } from './hooks'

type NavItem = { label: string; to: string }

export const NAV_ITEMS: NavItem[] = [
  { label: 'How it works', to: '/#how' },
  { label: 'For companies', to: '/companies' },
  { label: 'For agents', to: '/ai-agents' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'FAQ', to: '/faq' },
  { label: 'Blog', to: '/blog' },
]

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Hot Metal home">
      <span className="mark" aria-hidden="true">H</span>
      <span>Hot Metal</span>
    </Link>
  )
}

/**
 * The sticky top bar: a hairline appears once the page scrolls, and under 960px
 * the links fold into a sheet behind the menu button.
 */
export function MarketingNav({ signupUrl }: { signupUrl?: string }) {
  const { pathname, key: locationKey } = useLocation()
  const signedIn = useIsSignedIn()
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Escape closes the sheet and returns focus to the button that opened it.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      menuRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const current = (to: string) => (to === pathname ? 'page' : undefined)
  const closeMenu = () => setMenuOpen(false)

  // Any navigation (back/forward included) folds the sheet away.
  useEffect(() => setMenuOpen(false), [locationKey])

  return (
    <header className={scrolled ? 'top scrolled' : 'top'} id="top">
      <div className="top-in">
        <Brand />
        <nav className="links" aria-label="Main">
          {NAV_ITEMS.map((item) => (
            <Link key={item.to} to={item.to} aria-current={current(item.to)}>{item.label}</Link>
          ))}
        </nav>
        <div className="acts">
          {signedIn ? (
            <Link className="btn btn-p sm" to="/dashboard">Dashboard</Link>
          ) : (
            <>
              <Link className="signin" to="/sign-in">Sign in</Link>
              {signupUrl ? (
                <a className="btn btn-p sm" href={signupUrl}>Start writing free</a>
              ) : (
                <Link className="btn btn-p sm" to="/sign-up">Start writing free</Link>
              )}
            </>
          )}
          <button
            ref={menuRef}
            className="menu"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="sheet"
            aria-label="Menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span><span className="bar" /><span className="bar" /></span>
          </button>
        </div>
      </div>
      <nav className="sheet" id="sheet" aria-label="Menu" hidden={!menuOpen}>
        {NAV_ITEMS.map((item) => (
          <Link key={item.to} to={item.to} aria-current={current(item.to)} onClick={closeMenu}>{item.label}</Link>
        ))}
        {signedIn ? (
          <Link to="/dashboard" onClick={closeMenu}>Dashboard</Link>
        ) : (
          <Link to="/sign-in" onClick={closeMenu}>Sign in</Link>
        )}
      </nav>
    </header>
  )
}
