import { useMemo, type ReactNode } from 'react'
import type { Email, Me } from '../../shared/contract'
import { locate, type Span } from '../../shared/text'
import { Header } from '../pages/frame'

/** Words to mark in an email. */
export interface Mark {
  excerpt: string
  ink: string
  /** Filled in rather than underlined: the one being talked about. */
  strong?: boolean
}

type Placed = Span & Mark

function place(email: Email, marks: readonly Mark[]): Record<'subject' | 'body', Placed[]> {
  const placed = { subject: [] as Placed[], body: [] as Placed[] }
  for (const mark of marks) {
    const at = mark.excerpt === '' ? null : locate(email, mark.excerpt)
    if (at !== null) placed[at.field].push({ ...mark, start: at.start, end: at.end })
  }
  return placed
}

const MOST_LINES = 4

/** The text cut wherever a mark begins or ends, each piece with the inks that run under it. */
function Marked({ text, marks }: { text: string; marks: readonly Placed[] }) {
  const cuts = [...new Set([0, text.length, ...marks.flatMap(({ start, end }) => [start, end])])].sort((a, b) => a - b)
  return cuts.slice(0, -1).map((start, index) => {
    const piece = text.slice(start, cuts[index + 1])
    const here = marks.filter((mark) => mark.start <= start && mark.end > start)
    if (here.length === 0) return <span key={start}>{piece}</span>
    const inks = [...new Set(here.map(({ ink }) => ink))].slice(0, MOST_LINES)
    const strong = here.find((mark) => mark.strong)
    return (
      <mark
        key={`${start}-${inks.join()}`}
        className={strong ? 'is-strong' : undefined}
        style={{
          '--ink': (strong ?? here[0]!).ink,
          backgroundImage: inks.map((ink) => `linear-gradient(${ink}, ${ink})`).join(','),
          backgroundPosition: inks.map((_, line) => `0 calc(100% - ${line * 3}px)`).join(','),
        } as React.CSSProperties}
      >
        {piece}
      </mark>
    )
  })
}

/** Text that can be edited with marks under it: the marks are on a copy behind the field, which also gives it its height. */
function Field({ name, label, value, marks, placeholder, onChange }: { name: 'subject' | 'body'; label: string; value: string; marks: readonly Placed[]; placeholder?: string; onChange?: (value: string) => void }) {
  return (
    <div className={`field-${name}${onChange ? '' : ' is-read'}`}>
      <div className="sheet-copy" aria-hidden={onChange ? true : undefined}>
        <Marked text={value} marks={marks} />
        {/* A last empty line has no height of its own. */}
        {'\u200b'}
      </div>
      {onChange && (
        <textarea
          aria-label={label}
          name={name}
          value={value}
          placeholder={placeholder}
          rows={1}
          spellCheck
          onChange={(event) => onChange(name === 'subject' ? event.target.value.replace(/\n/g, ' ') : event.target.value)}
        />
      )}
    </div>
  )
}

export function EmailSheet({ email, marks = [], onChange, placeholder }: { email: Email; marks?: readonly Mark[]; onChange?: (email: Email) => void; placeholder?: string }) {
  const placed = useMemo(() => place(email, marks), [email, marks])
  return (
    <div className="email">
      <div className="subject-row">
        <span aria-hidden="true">Subject</span>
        <Field name="subject" label="Subject" value={email.subject} marks={placed.subject} onChange={onChange && ((subject) => onChange({ ...email, subject }))} />
      </div>
      <Field name="body" label="Email" value={email.body} marks={placed.body} placeholder={placeholder} onChange={onChange && ((body) => onChange({ ...email, body }))} />
    </div>
  )
}

/** The room, darker and colder the fewer lamps are on. */
export function Room({ warmth, me, children }: { warmth: number; me: Me; children: ReactNode }) {
  return (
    <div className="room" style={{ '--warmth': warmth } as React.CSSProperties}>
      <Header me={me} />
      <main>{children}</main>
    </div>
  )
}
