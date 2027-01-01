import { useState } from 'react'

/** What is happening to the email: looked at, written, or the notes on it put together. */
export type Doing = 'reading' | 'writing' | 'gathering'

const SCRIBBLE = 'M88 111q5-7 10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0'

/** An envelope that watches what is done to it. `inks` are the colours of the reviewers who are at work. */
export function Waiting({ doing, inks, calm }: { doing: Doing; inks: readonly string[]; calm: boolean }) {
  const [turn, setTurn] = useState(inks[0])
  // It stays one reviewer's for a whole pass, unless they finish.
  const at = Math.max(0, inks.indexOf(turn!))
  const ink = inks[at]
  return (
    <svg className={`waiting is-${doing}`} viewBox="0 0 260 136" aria-hidden="true">
      {doing === 'gathering' &&
        inks.map((color, index) => (
          <g key={color} className="slip" style={{ '--from': index % 2 === 0 ? -1 : 1, '--wait': index / inks.length } as React.CSSProperties}>
            <rect x="112" y="18" width="36" height="28" rx="3" fill="#fffdf4" />
            <path d="M118 27h24M118 36h15" stroke={color} strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
      <g className="envelope">
        <rect x="58" y="34" width="144" height="92" rx="9" fill="#fffdf4" />
        <path d="M62 38 122 73q8 5 16 0L198 38" fill="none" stroke="#d9d2ba" strokeWidth="4" strokeLinecap="round" />
        {[104, 156].map((x) => (
          <g key={x} className={x === 104 ? 'eye is-left' : 'eye is-right'}>
            <circle cx={x} cy="86" r="10" fill="#fff" stroke="#16204a" strokeWidth="2.5" />
            <circle className="pupil" cx={x} cy="86" r="5" fill="#16204a" />
          </g>
        ))}
        <path d={calm ? 'M120 97q10 10 20 0' : 'M122 102q8-6 16 0'} fill="none" stroke="#16204a" strokeWidth="3" strokeLinecap="round" />
        {doing === 'writing' && <path className="scribble" d={SCRIBBLE} pathLength="1" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />}
      </g>
      {doing !== 'gathering' && (
        // Back where it began, it is the next reviewer's.
        <g className="tool" onAnimationIteration={({ target, currentTarget }) => target === currentTarget && setTurn(inks[(at + 1) % inks.length])}>
          {doing === 'reading' ? (
            <>
              <path d="M122 104 144 126" stroke="#fffdf4" strokeWidth="13" strokeLinecap="round" />
              <path d="M122 104 144 126" stroke={ink} strokeWidth="8" strokeLinecap="round" />
              <circle cx="104" cy="86" r="24" fill="#a9c6ff" fillOpacity="0.28" stroke="#fffdf4" strokeWidth="11" />
              <circle cx="104" cy="86" r="24" fill="none" stroke={ink} strokeWidth="6" />
              <path d="M90 78a17 17 0 0 1 11-9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
            </>
          ) : (
            <g className="pencil">
              <path d="M88 111 92 98 100 106Z" fill="#16204a" />
              <path d="M96 102 126 72" stroke={ink} strokeWidth="12" />
              <path d="M126 72 131 67" stroke="#fffdf4" strokeWidth="12" />
            </g>
          )}
        </g>
      )}
    </svg>
  )
}
