import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import type { CouncilResult, Email, ExpertResult, Me, ReviewState, SessionState } from '../../shared/contract'
import { diffWords, locate, replaceQuote, type DiffPart } from '../../shared/text'
import { navigate, reviewerOf, reviewers } from '../lib/api'
import { glide, keep, prefersLessMotion, showFromTop, useCopy } from '../lib/browser'
import { tooLong } from '../lib/draft'
import { Seat } from '../table/lamp'
import { EmailSheet, Room, type Mark } from '../table/letter'
import { HotMetal } from './frame'
import { CouncilNotes, ReviewerNotes, type FixFor } from './notes'
import { ContactField, onSubmit, TooLong, useStart } from './start'

interface Sheet {
  id: string
  label: string
  email: Email
}

/** Every version of the email there is: theirs, the Council's, its test version and each reviewer's. */
function sheetsOf({ mode, brief, council, reviews }: SessionState): Sheet[] {
  const result = council?.result
  const sheet = (id: string, label: string, email: Email | null | undefined): Sheet[] => (email == null ? [] : [{ id, label, email }])
  return [
    ...sheet('yours', 'Yours', mode === 'write' ? null : brief.email),
    ...sheet('council', 'The Council’s', result?.email),
    ...sheet('council_test', 'To test against it', result?.testVariant?.email),
    ...reviews.flatMap((review) => sheet(review.reviewer, `${reviewerOf(review.reviewer).plate}’s`, review.result?.email)),
  ]
}

/** What the visitor did to the emails: their text by sheet, and the suggestions they took. */
interface Work {
  edits: Record<string, Email>
  applied: string[]
}

const MOST_UNDONE = 100
const PAUSE_MS = 1_500

export function Result({ session, me }: { session: SessionState; me: Me }) {
  const { mode, council, reviews, before, token } = session
  const sheets = useMemo(() => sheetsOf(session), [session])
  const finished = reviews.filter((review) => review.result !== null)
  const [selected, setSelected] = useState<string | null>(council?.result ? null : (finished[0]?.reviewer ?? null))
  const [open, setOpen] = useState(() => (sheets.find(({ id }) => id === 'council') ?? (mode === 'write' ? sheets.find(({ id }) => id === selected) : undefined) ?? sheets[0])?.id ?? 'yours')
  const [work, setWork] = useState<Work>(() => {
    const kept = keep.get<Partial<Work>>(`edits:${token}`)
    return { edits: kept?.edits ?? {}, applied: kept?.applied ?? [] }
  })
  const [undo, setUndo] = useState<(Work & { sheet: string })[]>([])
  /** The sheet being typed on, and when last. Typing without a pause is undone in one go. */
  const typing = useRef<{ sheet: string; at: number } | null>(null)
  const { edits, applied } = work
  const [comparing, setComparing] = useState(false)
  const [pointed, setPointed] = useState('')
  const letter = useRef<HTMLDivElement>(null)
  const notes = useRef<HTMLDivElement>(null)

  const original = (id: string): Email => sheets.find((sheet) => sheet.id === id)?.email ?? session.brief.email
  const emailOn = (id: string): Email => edits[id] ?? original(id)
  const put = (next: Work) => {
    setWork(next)
    keep.set(`edits:${token}`, next)
  }
  const edit = (id: string, email: Email, { typed = false, fix }: { typed?: boolean; fix?: string } = {}) => {
    const goesOn = typed && typing.current?.sheet === id && Date.now() - typing.current.at < PAUSE_MS
    if (!goesOn) setUndo([...undo, { ...work, sheet: id }].slice(-MOST_UNDONE))
    typing.current = typed ? { sheet: id, at: Date.now() } : null
    put({ edits: { ...edits, [id]: email }, applied: fix === undefined ? applied : [...applied, fix] })
  }
  const stepBack = ({ sheet, ...before }: Work & { sheet: string }) => {
    typing.current = null
    put(before)
    setOpen(sheet)
    setUndo(undo.slice(0, -1))
  }
  const current = emailOn(open)
  const review = reviews.find((one) => one.reviewer === selected)
  /** The email these notes are about: theirs, or in a session that wrote one, the one that was written. */
  const noted = mode === 'write' ? (selected ?? 'council') : 'yours'

  const select = (id: string | null) =>
    showFromTop(notes, () => {
      setSelected(id)
      setPointed('')
      const theirs = id === null ? 'council' : id
      if (mode === 'write' && sheets.some((sheet) => sheet.id === theirs)) setOpen(theirs)
      else if (mode !== 'write' && id !== null) setOpen('yours')
    })

  const last = undo.at(-1)
  /** The email can be far up the page from the note about it. */
  const showWords = (words: string) => {
    flushSync(() => {
      setOpen(noted)
      setComparing(false)
      setPointed(words)
    })
    letter.current?.querySelector('mark.is-strong')?.scrollIntoView({ block: 'center', behavior: prefersLessMotion() ? 'auto' : 'smooth' })
  }

  const fixFor: FixFor = ({ excerpt, action, replacement }) => {
    const fix = JSON.stringify([noted, excerpt, action, replacement])
    const now = emailOn(noted)
    if (excerpt === '' || locate(original(noted), excerpt) === null) return { state: 'none' }
    const at = locate(now, excerpt)
    // The quoted words can still be there after a fix: in what replaced them, or a second time.
    const isIn = action === 'replace' && applied.includes(fix) && locate(now, replacement) !== null
    if (at === null || isIn) {
      const wasLast = last !== undefined && applied.at(-1) === fix && last.applied.length < applied.length
      return { state: 'done', show: isIn ? () => showWords(replacement) : undefined, undo: wasLast ? () => stepBack(last) : undefined }
    }
    return {
      state: 'open',
      show: () => showWords(excerpt),
      apply: () => {
        const text = replaceQuote(now[at.field], excerpt, replacement)
        if (text === null) return
        edit(noted, { ...now, [at.field]: text }, { fix })
        setOpen(noted)
        setComparing(false)
        setPointed(replacement)
      },
    }
  }

  const marks = useMemo<Mark[]>(() => {
    if (open !== noted) return []
    const pointing: Mark[] = pointed === '' ? [] : [{ excerpt: pointed, ink: selected === null ? '#16204a' : reviewerOf(selected).ink, strong: true }]
    const from = selected === null ? (mode === 'write' ? [] : finished) : finished.filter(({ reviewer }) => reviewer === selected)
    return [...pointing, ...from.flatMap((one) => one.result!.findings.map(({ excerpt }) => ({ excerpt, ink: reviewerOf(one.reviewer).ink })))]
  }, [open, noted, pointed, selected, session])

  const changed = (id: string) => edits[id] !== undefined && (edits[id].subject !== original(id).subject || edits[id].body !== original(id).body)
  const canCompare = mode !== 'write' && (open !== 'yours' || changed('yours'))
  const verdict = council?.result?.verdict ?? finished.find(({ reviewer }) => reviewer === selected)?.result?.assessment ?? finished[0]?.result?.assessment
  const subjects = selected === null ? (council?.result?.alternativeSubjects ?? []) : (review?.result?.alternatives.map(({ subject }) => subject) ?? [])

  return (
    <>
      <Room warmth={1} me={me}>
        <div className="verdict">
          <Score score={session.score} before={before?.score ?? null} />
          <div>
            <h1 tabIndex={-1}>{verdict}</h1>
            <p>
              {mode === 'write' ? 'The score is the average of the reviewers’ own drafts. It says how they hold up' : 'The score says how the email holds up'} against the reviewers’ rules, not how many people will answer.
              {before?.token && (
                <>
                  {' '}
                  <a href={`/s/${before.token}`}>See the version before this one</a>
                </>
              )}
            </p>
          </div>
        </div>

        <div className={`desk${comparing && canCompare ? ' is-comparing' : ''}`}>
          <div className="rail" role="group" aria-label="Whose notes to read">
            {council !== null && (
              <button type="button" className="council-seat" aria-pressed={selected === null} onClick={() => select(null)}>
                <b>The Council</b>
                <span>{council.result ? 'All of it together' : 'Couldn’t finish'}</span>
              </button>
            )}
            {reviewers
              .filter(({ id }) => reviews.some((one) => one.reviewer === id))
              .map((reviewer) => {
                const one = reviews.find((other) => other.reviewer === reviewer.id)!
                const was = before?.reviews.find((other) => other.reviewer === reviewer.id)?.score
                const score = one.result?.score
                const note = one.result === null ? 'Couldn’t finish' : score == null ? 'No score' : was != null ? `${was} → ${score}` : `Gives it ${score}`
                return <Seat key={reviewer.id} reviewer={reviewer} on={one.result !== null && (selected === null || selected === reviewer.id)} pressed={selected === reviewer.id} rules={one.result?.ruleResults.map(({ status }) => status)} note={note} label={`${reviewer.name}: ${note}`} disabled={one.result === null} onClick={() => select(selected === reviewer.id && council !== null ? null : reviewer.id)} />
              })}
          </div>

          <div className="paper" ref={letter}>
            <div className="sheet-tabs" role="group" aria-label="Version of the email">
              {sheets
                .filter(({ id }) => ['yours', 'council', 'council_test'].includes(id) || id === selected || id === open)
                .map(({ id, label }) => (
                  <button type="button" key={id} aria-pressed={open === id} onClick={() => setOpen(id)}>
                    {label}
                  </button>
                ))}
            </div>
            {comparing && canCompare ? (
              <Compare from={session.brief.email} to={current} label={sheets.find(({ id }) => id === open)!.label} />
            ) : (
              <div className="letter" style={{ viewTransitionName: 'letter' }}>
                <EmailSheet email={current} marks={marks} onChange={(email) => edit(open, email, { typed: true })} />
              </div>
            )}
            <div className="tools">
              <CopyButtons email={current} />
              {canCompare && (
                <button type="button" className="quiet" aria-pressed={comparing} onClick={() => glide(() => setComparing(!comparing))}>
                  {comparing ? 'Hide what changed' : 'Show what changed'}
                </button>
              )}
              {last && (
                <button type="button" className="quiet" onClick={() => stepBack(last)}>
                  Undo
                </button>
              )}
            </div>
            {subjects.length > 0 && (
              <div className="subjects">
                <h2>Other subjects to try</h2>
                {subjects.map((subject) => (
                  <button type="button" key={subject} aria-pressed={current.subject === subject} onClick={() => edit(open, { ...current, subject })}>
                    {subject}
                  </button>
                ))}
              </div>
            )}
            <Again session={session} me={me} email={current} changed={open !== 'yours' || changed('yours')} />
          </div>

          <div className="notes" ref={notes} tabIndex={0} role="region" aria-label="Notes">
            {review?.result ? (
              <ReviewerNotes key={review.reviewer} review={review as ReviewState<ExpertResult> & { result: ExpertResult }} fixFor={fixFor} />
            ) : council?.result ? (
              <CouncilNotes result={council.result as CouncilResult} fixFor={fixFor} failed={reviews.filter(({ result }) => result === null).map(({ reviewer }) => reviewer)} onSelect={select} />
            ) : (
              <p>Choose a reviewer to read their notes.</p>
            )}
            <More notes={notes} />
          </div>
        </div>
      </Room>
      <div className="below">
        <HotMetal />
      </div>
    </>
  )
}

/** Where the notes scroll beside the email: that there are more of them below, and the way there. */
function More({ notes }: { notes: RefObject<HTMLDivElement | null> }) {
  const end = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setMore(!entry!.isIntersecting), { root: notes.current })
    watch.observe(end.current!)
    return () => watch.disconnect()
  }, [notes])
  const goOn = () => {
    const box = notes.current!
    const { top, bottom } = box.getBoundingClientRect()
    // The column can be taller than the window: most of what is in view, so that no line is missed.
    const inView = Math.min(bottom, window.innerHeight) - Math.max(top, 0)
    box.focus({ preventScroll: true })
    box.scrollBy({ top: inView * 0.75, behavior: prefersLessMotion() ? 'auto' : 'smooth' })
  }
  return (
    <>
      <div ref={end} style={{ height: 1 }} />
      {more && (
        <div className="more">
          <button type="button" onClick={goOn}>
            More notes
            <svg viewBox="0 0 12 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 1v11M1.5 7.5 6 12l4.5-4.5" />
            </svg>
          </button>
        </div>
      )}
    </>
  )
}

function Score({ score, before }: { score: number | null; before: number | null }) {
  return (
    <p className="score" aria-label={score === null ? 'No score' : `Editorial score ${score} out of 100${before === null ? '' : `, it was ${before}`}`}>
      {before !== null && <s>{before}</s>}
      <strong>{score ?? '–'}</strong>
      <span>of 100</span>
    </p>
  )
}

function CopyButtons({ email }: { email: Email }) {
  const { copied, copy } = useCopy()
  return (
    <>
      <button type="button" className="quiet" onClick={() => copy(email.body, 'body')}>
        {copied === 'body' ? 'Copied' : 'Copy email'}
      </button>
      <button type="button" className="quiet" disabled={email.subject === ''} onClick={() => copy(email.subject, 'subject')}>
        {copied === 'subject' ? 'Copied' : 'Copy subject'}
      </button>
    </>
  )
}

function Compare({ from, to, label }: { from: Email; to: Email; label: string }) {
  const [subject, body] = [diffWords(from.subject, to.subject), diffWords(from.body, to.body)]
  const side = (parts: DiffPart[], hide: DiffPart['kind']) =>
    parts.filter(({ kind }) => kind !== hide).map(({ text, kind }, index) => (kind === 'same' ? <span key={index}>{text}</span> : kind === 'removed' ? <del key={index}>{text}</del> : <ins key={index}>{text}</ins>))
  return (
    <div className="pair">
      {(['added', 'removed'] as const).map((hide) => (
        <div className="letter" key={hide}>
          <h2>{hide === 'added' ? 'Your original' : label === 'Yours' ? 'Yours now' : label}</h2>
          <div className="email is-plain">
            <p>
              <b>{side(subject, hide)}</b>
            </p>
            <p>{side(body, hide)}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** The version on the letter goes back to the same reviewers, and the next result shows both scores. */
function Again({ session, me, email, changed }: { session: SessionState; me: Me; email: Email; changed: boolean }) {
  const [contact, setContact] = useState('')
  const { busy, error, start } = useStart((token) => glide(() => navigate(`/s/${token}`)))
  const long = tooLong('review', { ...session.brief, email })
  const send = () =>
    void start({ mode: 'review', reviewers: session.reviews.map(({ reviewer }) => reviewer), brief: { ...session.brief, email } }, contact, session.mine ? session.token : undefined)
  return (
    <form className="again" onSubmit={onSubmit(send)}>
      {changed && <ContactField me={me} value={contact} onChange={setContact} />}
      <button className="primary" disabled={busy || !changed || long !== '' || email.body.trim() === ''}>
        {busy ? 'Sending…' : 'Test this version'}
      </button>
      <p>{changed ? `The same reviewers read it fresh${session.mine ? ', and you see both scores' : ''}.` : 'Change something first, or pick another version.'}</p>
      <TooLong text={long} />
      <p role="alert">{error}</p>
    </form>
  )
}
