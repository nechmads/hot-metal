/**
 * The marketing pages' line icons, as drawn in the prototype: 24px grid,
 * stroke only, styled by `svg.i` (and `svg.i.s` for the small size).
 */
import type { ReactNode } from 'react'

function Icon({ small = true, className, children }: { small?: boolean; className?: string; children: ReactNode }) {
  return (
    <svg className={['i', small && 's', className].filter(Boolean).join(' ')} viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  )
}

export function ArrowRight() {
  return <Icon><path d="M5 12h14M13 6l6 6-6 6" /></Icon>
}

export function Check({ small = true }: { small?: boolean }) {
  return <Icon small={small}><path d="M5 12.5 9.5 17 19 7.5" /></Icon>
}

export function Plus() {
  return <Icon><path d="M12 5v14M5 12h14" /></Icon>
}

export function Mic() {
  return (
    <Icon>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </Icon>
  )
}

export function ArrowUp() {
  return <Icon small={false}><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></Icon>
}

export function Close() {
  return <Icon small={false}><path d="M6 6l12 12M18 6 6 18" /></Icon>
}

export function Globe() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.6 2.6 2.6 14.4 0 17M12 3.5c-2.6 2.6-2.6 14.4 0 17" />
    </Icon>
  )
}

/** The plus that turns into a cross on an open FAQ answer (`.pm`). */
export function FaqMark() {
  return (
    <span className="pm" aria-hidden="true">
      <svg className="i s" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
    </span>
  )
}

export function Play() {
  return (
    <svg className="i pp" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function Pause() {
  return (
    <svg className="i pp" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6.5" y="5" width="3.8" height="14" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="13.7" y="5" width="3.8" height="14" rx="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}
