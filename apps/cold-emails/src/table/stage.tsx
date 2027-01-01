import type { ReactNode } from 'react'
import type { ReviewerInfo } from '../../shared/contract'
import { reviewers } from '../lib/api'

/** The table from above, with the six seats around what lies on it. */
export function Stage({ on, seat, children }: { on: (id: string) => boolean; seat: (reviewer: ReviewerInfo) => ReactNode; children: ReactNode }) {
  const half = Math.ceil(reviewers.length / 2)
  return (
    <div className="table">
      <div className="light" aria-hidden="true">
        {reviewers.map(({ id }, index) => (
          <i key={id} className={on(id) ? 'is-on' : undefined} style={{ '--side': index < half ? 0 : 1, '--row': (index % half) / (half - 1) } as React.CSSProperties} />
        ))}
      </div>
      <div className="seats is-left">{reviewers.slice(0, half).map(seat)}</div>
      <div className="middle">{children}</div>
      <div className="seats is-right">{reviewers.slice(half).map(seat)}</div>
    </div>
  )
}
