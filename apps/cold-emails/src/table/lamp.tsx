import { useId, type ReactNode } from 'react'
import type { ReviewerInfo, RuleStatus } from '../../shared/contract'

const DOTS = 15

/** An enamel desk lamp from straight above. The ring around it is the reviewer's rules, one dot each. */
export function Lamp({ on, rules = [], count = DOTS }: { on: boolean; rules?: readonly RuleStatus[]; count?: number }) {
  const glow = useId()
  return (
    <svg className={`lamp${on ? ' is-on' : ''}`} viewBox="0 0 140 140" aria-hidden="true">
      <radialGradient id={glow}>
        <stop offset="0.5" stopColor="#fff3cf" />
        <stop offset="0.78" stopColor="#ffd98a" stopOpacity="0.85" />
        <stop offset="1" stopColor="#ffb62e" stopOpacity="0" />
      </radialGradient>
      <circle className="lamp-glow" cx="70" cy="70" r="88" fill={`url(#${glow})`} />
      <circle className="lamp-shade" cx="70" cy="70" r="46" />
      <path className="lamp-shine" d="M38 56a36 36 0 0 1 30-23" />
      <circle className="lamp-rim" cx="70" cy="70" r="45" />
      <g className="lamp-arm">
        <path d="M70 70 L-6 26" />
        <circle cx="-6" cy="26" r="13" />
        <circle cx="70" cy="70" r="12" />
      </g>
      {Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * 2 * Math.PI - Math.PI / 2
        const status = rules[index]
        return <circle key={index} className={`dot ${status ?? 'empty'}`} cx={70 + 59 * Math.cos(angle)} cy={70 + 59 * Math.sin(angle)} r={status === undefined ? 1.8 : 3.6} />
      })}
    </svg>
  )
}

/** A reviewer's place at the table: their lamp and name plate. */
export function Seat({
  reviewer,
  name = reviewer.plate,
  on,
  pressed,
  rules,
  note,
  label,
  title = label,
  onClick,
  disabled,
}: {
  reviewer: ReviewerInfo
  name?: string
  on: boolean
  pressed?: boolean
  rules?: readonly RuleStatus[]
  note: ReactNode
  label: string
  title?: string
  onClick?: () => void
  disabled?: boolean
}) {
  const style = { '--ink': reviewer.ink, viewTransitionName: `seat-${reviewer.id}` } as React.CSSProperties
  const inside = (
    <>
      <Lamp on={on} rules={rules} />
      <span className="plate">
        <b>{name}</b>
        <span>{note}</span>
      </span>
    </>
  )
  return onClick === undefined ? (
    <div className="seat" style={style} role="img" aria-label={label}>
      {inside}
    </div>
  ) : (
    <button type="button" className="seat" style={style} aria-pressed={pressed} aria-label={label} title={title} onClick={onClick} disabled={disabled}>
      {inside}
    </button>
  )
}
