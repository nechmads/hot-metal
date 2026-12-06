import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

export interface SegmentOption<T extends string> {
  value: T
  label: string
  count?: number
}

interface SegmentedProps<T extends string> {
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  /** The id of the panel the tabs control. */
  controls?: string
  /** Gives each tab the id `${idPrefix}-${value}`, so the panel can name the selected tab. */
  idPrefix?: string
  className?: string
}

/**
 * A row of tabs with a white pill that slides to the chosen one. The pill
 * jumps into place on first paint and springs after that. Arrow keys move
 * between tabs (one tab stop, as tablists do).
 */
export function Segmented<T extends string>({ options, value, onChange, label, controls, idPrefix, className }: SegmentedProps<T>) {
  const root = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)
  const [instant, setInstant] = useState(true)

  const place = useCallback(() => {
    const on = root.current?.querySelector<HTMLElement>('[aria-selected=true]')
    setPill(on ? { x: on.offsetLeft, w: on.offsetWidth } : null)
  }, [])

  // Counts change a tab's width, so re-measure when they do.
  const counts = options.map((o) => o.count ?? '').join(',')
  useLayoutEffect(place, [place, value, counts])
  useEffect(() => {
    const frame = requestAnimationFrame(() => setInstant(false))
    window.addEventListener('resize', place)
    // Web fonts can land after the first measure and widen the labels.
    document.fonts?.ready.then(place).catch(() => {})
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', place)
    }
  }, [place])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = options.findIndex((o) => o.value === value)
    const last = options.length - 1
    const next =
      e.key === 'ArrowRight' ? (at === last ? 0 : at + 1)
      : e.key === 'ArrowLeft' ? (at <= 0 ? last : at - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1
    if (next < 0) return
    e.preventDefault()
    onChange(options[next].value)
    root.current?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus()
  }

  return (
    <div ref={root} className={`seg${className ? ` ${className}` : ''}`} role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      <span
        className={`ind${instant ? ' instant' : ''}`}
        aria-hidden="true"
        style={pill ? { transform: `translateX(${pill.x}px)`, width: pill.w } : { opacity: 0 }}
      />
      {options.map((o) => {
        const selected = o.value === value
        return (
          <button
            key={o.value}
            id={idPrefix ? `${idPrefix}-${o.value}` : undefined}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={controls}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
          >
            {o.label}
            {o.count !== undefined && <span className="n">{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
