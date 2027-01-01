import type { MouseEvent, ReactNode } from 'react'
import type { Me } from '../../shared/contract'
import { navigate } from '../lib/api'
import { glide } from '../lib/browser'

const HOT_METAL = 'https://hotmetalapp.com/?utm_source=cold-email-council&utm_medium=tool'

/** A link inside the site. */
export function To({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const go = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    glide(() => navigate(href))
  }
  return (
    <a href={href} className={className} onClick={go}>
      {children}
    </a>
  )
}

export function Header({ me }: { me: Me }) {
  return (
    <header className="top">
      <To href="/">Cold Email Council</To>
      <nav>
        {(me.sessions.length > 0 || me.profiles.length > 0) && <To href="/desk">Your emails</To>}
        <a href={`${HOT_METAL}&utm_content=header`}>
          <span className="by">by </span>Hot Metal
        </a>
      </nav>
    </header>
  )
}

export function HotMetal() {
  return (
    <section className="hot-metal">
      <h2>They’ll look you up before they answer</h2>
      <p>A cold email gets easier when there’s something good to find. Hot Metal helps you write and publish posts in your own voice, so your name leads somewhere.</p>
      <a className="primary" href={`${HOT_METAL}&utm_content=result`}>
        Start writing with Hot Metal
      </a>
      <p>Free plan. No credit card needed.</p>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="bottom">
      <p>Independent teaching adaptations of published work. None of the people named here are involved in this tool or endorse it.</p>
      <p>
        Made by <a href={`${HOT_METAL}&utm_content=footer`}>Hot Metal</a>. <a href="https://hotmetalapp.com/privacy">Privacy</a>
      </p>
    </footer>
  )
}
