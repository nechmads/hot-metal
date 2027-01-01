import { useEffect, useState } from 'react'
import type { Brief } from '../../shared/contract'
import { navigate, reviewerOf, reviewers, useMe, useRulebooks } from '../lib/api'
import { glide, keep, prefersLessMotion, useTitle } from '../lib/browser'
import { freshDraft, restoreDraft, tooLong, typedEarly, type Draft } from '../lib/draft'
import { Seat } from '../table/lamp'
import { EmailSheet, Room } from '../table/letter'
import { Stage } from '../table/stage'
import { Footer, HotMetal } from './frame'
import { ContactField, Context, DetailsDialog, onSubmit, Questions, TooLong, useStart } from './start'

/** How much of the warmth is the lamps. The rest comes with the reviews. */
export const LAMPLIGHT = 0.2

export function Landing() {
  useTitle('Test your cold email against top advice')
  const { me, refresh } = useMe()
  const [draft, setDraft] = useState<Draft>(freshDraft)
  const [lit, setLit] = useState(0)
  const [details, setDetails] = useState(false)
  const [contact, setContact] = useState('')
  const { busy, error, start } = useStart((token) => {
    // The sender stays for the next email; what was for this one goes.
    keep.set('draft', { ...draft, brief: { ...freshDraft().brief, sender: draft.brief.sender } })
    glide(() => navigate(`/s/${token}`))
  })

  // The page is there before its script. Until then the button must not send the email anywhere.
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const restored = restoreDraft(keep.get<Draft>('draft'))
    setDraft(restored)
    setContact(typedEarly.email)
    for (const name of Object.keys(typedEarly) as (keyof typeof typedEarly)[]) typedEarly[name] = ''
    setReady(true)
  }, [])

  // The lamps come on one after the other.
  useEffect(() => {
    if (lit >= reviewers.length) return
    if (prefersLessMotion()) return setLit(reviewers.length)
    const timer = setTimeout(() => setLit(lit + 1), lit === 0 ? 700 : 230)
    return () => clearTimeout(timer)
  }, [lit])

  const change = (next: Draft) => {
    setDraft(next)
    keep.set('draft', next)
  }
  const { mode, brief } = draft
  const setBrief = (next: Brief) => change({ ...draft, brief: next })
  const isOn = (id: string) => draft.reviewers.includes(id) && reviewers.findIndex((reviewer) => reviewer.id === id) < lit
  const toggle = (id: string) => {
    const next = draft.reviewers.includes(id) ? draft.reviewers.filter((other) => other !== id) : reviewers.filter((reviewer) => reviewer.id === id || draft.reviewers.includes(reviewer.id)).map((reviewer) => reviewer.id)
    change({ ...draft, reviewers: next })
  }
  const long = tooLong(mode, brief)
  const warmth = (reviewers.filter(({ id }) => isOn(id)).length / reviewers.length) * LAMPLIGHT
  const writing = mode === 'write'
  const count = draft.reviewers.length
  const against = count === reviewers.length ? '' : count === 1 ? ` with ${reviewerOf(draft.reviewers[0]!).plate}` : ` with ${count} experts`

  return (
    <>
      <Room warmth={warmth} me={me}>
        <div className="opening">
          <h1 tabIndex={-1}>{writing ? 'Get a cold email built on top advice' : 'Test your cold email against top advice'}</h1>
          <p>{writing ? 'Answer three questions, and get a cold email that follows the advice of the top experts in the field.' : 'See how your cold email stacks up against the advice of the top experts in the field.'}</p>
        </div>

        <form method="post" onSubmit={onSubmit(() => void start(draft, contact))}>
          <Stage
            on={isOn}
            seat={(reviewer) => {
              const chosen = draft.reviewers.includes(reviewer.id)
              return <Seat key={reviewer.id} reviewer={reviewer} name={reviewer.name} on={isOn(reviewer.id)} pressed={chosen} note={chosen ? reviewer.lens : 'Left out'} label={`${reviewer.name}: ${reviewer.lens}`} title={chosen ? `Leave ${reviewer.name} out` : `Bring ${reviewer.name} back`} onClick={() => toggle(reviewer.id)} />
            }}
          >
            <div className="letter" style={{ viewTransitionName: 'letter' }}>
              {writing ? (
                <Questions brief={brief} onChange={setBrief} required onMore={() => setDetails(true)} />
              ) : (
                <>
                  <EmailSheet email={brief.email} onChange={(email) => setBrief({ ...brief, email })} placeholder="Paste your cold email here" />
                  <Context brief={brief} onChange={setBrief} onMore={() => setDetails(true)} />
                </>
              )}
              <div className="send">
                <ContactField me={me} value={contact} onChange={setContact} />
                <button className="primary" disabled={!ready || busy || long !== '' || count === 0}>
                  {count === 0 ? 'Choose at least one expert' : busy ? 'Sending…' : `${writing ? 'Write' : 'Test'} my email${against}`}
                </button>
                <TooLong text={long} />
                <p role="alert">{error}</p>
              </div>
            </div>
            <p className="other">
              {writing ? 'Already have an email?' : 'No email yet?'}{' '}
              <button type="button" className="link" onClick={() => change({ ...draft, mode: writing ? 'rewrite' : 'write' })}>
                {writing ? 'Test it' : 'Have one written for you'}
              </button>
            </p>
          </Stage>
        </form>
        {details && <DetailsDialog draft={draft} me={me} onChange={change} onSaved={refresh} onClose={() => setDetails(false)} />}
      </Room>

      <div className="below">
        <Rulebooks />
        <section className="answers">
          <h2>Fair questions</h2>
          <dl>
            <div>
              <dt>Are these the real people?</dt>
              <dd>No. Each reviewer is our own reading of one expert’s published work, made for teaching. None of the people named here took part in it, reviewed it or endorse it.</dd>
            </div>
            <div>
              <dt>Does a high score mean more replies?</dt>
              <dd>No. The score says how your email holds up against the reviewers’ rules. Nobody can tell you from the text alone who will answer.</dd>
            </div>
            <div>
              <dt>Will it make things up about my prospect?</dt>
              <dd>It works only with what you give it, leaves a gap where something is missing, and flags any number you didn’t supply. Read the email once more before you send it.</dd>
            </div>
            <div>
              <dt>Where does my email go?</dt>
              <dd>To the AI model that reviews it and into your own list on this site, so you can come back. Only people with the link can open a result, and you can delete it from “Your emails” any time. Your address stays with Hot Metal.</dd>
            </div>
          </dl>
        </section>
        <HotMetal />
      </div>
      <Footer />
    </>
  )
}

function Rulebooks() {
  const books = useRulebooks()
  const [open, setOpen] = useState(reviewers[0]!.id)
  const book = books.find(({ id }) => id === open)
  const reviewer = reviewers.find(({ id }) => id === open)!
  return (
    <section className="rulebooks" style={{ '--ink': reviewer.ink } as React.CSSProperties}>
      <h2>Where the advice comes from</h2>
      <p>Each review follows a rulebook we built from one expert’s published work. Every rule is here, with its sources.</p>
      <div className="names" role="group" aria-label="Reviewers">
        {reviewers.map(({ id, name, ink }) => (
          <button type="button" key={id} aria-pressed={id === open} style={{ '--ink': ink } as React.CSSProperties} onClick={() => setOpen(id)}>
            {name}
          </button>
        ))}
      </div>
      <h3>{reviewer.lens}</h3>
      {book && (
        <>
          <ol>
            {book.rules.map((rule) => (
              <li key={rule.id}>
                <b>{rule.title}</b> {rule.instruction}
              </li>
            ))}
          </ol>
          <p className="sources">
            Read for this rulebook:{' '}
            {book.sources.map((source, index) => (
              <span key={source.id}>
                {index > 0 && ', '}
                <a href={source.url} target="_blank" rel="noreferrer nofollow">
                  {source.title}
                </a>
              </span>
            ))}
          </p>
        </>
      )}
    </section>
  )
}
