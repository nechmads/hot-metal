import { useRef, type HTMLAttributes, type RefObject } from 'react'
import { cx, useReveal } from './hooks'

type RvTag = 'div' | 'article' | 'figure' | 'p' | 'ol'

/**
 * An element that rises into place the first time it scrolls into view (the
 * prototype's `.rv`). Visible in the pre-rendered HTML and without JS.
 */
export function Rv({ as = 'div', className, ...rest }: { as?: RvTag } & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null)
  const shown = useReveal(ref)
  // One concrete tag type keeps the ref and props simple; all of them take the same attributes.
  const Tag = as as 'div'
  return <Tag ref={ref as RefObject<HTMLDivElement>} className={cx(className, 'rv', shown && 'in')} {...rest} />
}
