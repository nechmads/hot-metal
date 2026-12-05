import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { UserButton } from '@clerk/react'
import { Icon, type IconName } from '../icons'
import { V2_BASE, v2Path } from '../paths'

const ITEMS: { key: string; label: string; icon: IconName; to: string }[] = [
  { key: 'home', label: 'Home', icon: 'home', to: v2Path() },
  { key: 'stories', label: 'Stories', icon: 'stories', to: v2Path('/stories') },
  { key: 'blog', label: 'Blog', icon: 'blog', to: v2Path('/blogs') },
  { key: 'voice', label: 'Voice', icon: 'wave', to: v2Path('/voice') },
]

/** Which rail item a v2 URL belongs to (a story belongs to Stories, etc.). */
export function railKeyFor(pathname: string): string | null {
  const rest = pathname.slice(V2_BASE.length).replace(/\/+$/, '')
  if (rest === '') return 'home'
  if (rest.startsWith('/stories')) return 'stories'
  if (rest.startsWith('/blogs')) return 'blog'
  if (rest.startsWith('/voice')) return 'voice'
  return null
}

export function Rail() {
  const { pathname } = useLocation()
  const active = railKeyFor(pathname)
  const settingsOpen = pathname.startsWith(v2Path('/settings'))
  const nav = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [instant, setInstant] = useState(true)

  const place = useCallback(() => {
    const link = nav.current?.querySelector<HTMLElement>(`a[data-r="${active}"]`)
    setPill(link ? { x: link.offsetLeft, y: link.offsetTop, w: link.offsetWidth, h: link.offsetHeight } : null)
  }, [active])

  useLayoutEffect(place, [place])
  useEffect(() => {
    // The first placement jumps; later moves slide with the spring.
    const frame = requestAnimationFrame(() => setInstant(false))
    window.addEventListener('resize', place)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', place)
    }
  }, [place])

  return (
    <nav className="rail" aria-label="Main">
      <Link className="logo" to={v2Path()} aria-label="Hot Metal home">
        H
      </Link>
      <div className="nav" ref={nav}>
        <span
          className={`pill${instant ? ' instant' : ''}`}
          style={
            pill
              ? { transform: `translate(${pill.x}px,${pill.y}px)`, width: pill.w, height: pill.h }
              : { opacity: 0 }
          }
        />
        {ITEMS.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            data-r={item.key}
            className={active === item.key ? 'on' : undefined}
            aria-current={active === item.key ? 'page' : undefined}
          >
            <Icon name={item.icon} />
            {item.label}
          </Link>
        ))}
      </div>
      <div className="rail-foot">
        <Link className="classic" to={v2Path('/settings')} aria-current={settingsOpen ? 'page' : undefined}>
          <Icon name="sliders" small />
          Settings
        </Link>
        <Link className="classic" to="/dashboard" title="Back to the classic dashboard">
          <Icon name="left" small />
          Classic
        </Link>
        <UserButton />
      </div>
    </nav>
  )
}
