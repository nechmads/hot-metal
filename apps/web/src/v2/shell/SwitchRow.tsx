import { useId, type ReactNode } from 'react'

/**
 * One setting in a settings card: its name, a line on it, and a switch.
 * What's under it (`children`) shows only while it's on.
 */
export function SwitchRow({
  label,
  hint,
  on,
  onToggle,
  busy,
  children,
}: {
  label: string
  hint?: string
  on: boolean
  onToggle: () => void
  /** While a change is being saved: the switch stays focusable but ignores taps. */
  busy?: boolean
  children?: ReactNode
}) {
  const id = useId()
  const hintId = useId()
  return (
    <div className="setrow">
      <div className="shead">
        <span className="grow">
          <b id={id}>{label}</b>
          {hint && <small id={hintId}>{hint}</small>}
        </span>
        <button
          type="button"
          className="switch sm"
          role="switch"
          aria-checked={on}
          aria-labelledby={id}
          aria-describedby={hint ? hintId : undefined}
          aria-disabled={busy || undefined}
          onClick={() => !busy && onToggle()}
        />
      </div>
      {on && children}
    </div>
  )
}
