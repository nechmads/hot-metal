import { useEffect, useState } from 'react'
import { MODES, type Mode } from '../../shared/contract'
import { navigate, presets, reviewerOf, reviewers, useMe, useRulebooks } from '../lib/api'
import { glide, keep, prefersLessMotion, useTitle } from '../lib/browser'
import { examples, freshDraft, restoreDraft, tooLong, typedEarly, withEmail, withoutExample, type Draft } from '../lib/draft'
import { Seat } from '../table/lamp'
import { EmailSheet, Room } from '../table/letter'
import { Stage } from '../table/stage'
import { Footer, HotMetal } from './frame'
import { CardDialog, CardTabs, ContactField, onSubmit, TooLong, useStart, type Card } from './start'
import sample from './sample.json'

const MODE_LABELS: Record<Mode, string> = { review: 'Review mine', rewrite: 'Rewrite mine', write: 'Write one' }
const ACTIONS: Record<Mode, string> = { review: 'Review my email', rewrite: 'Review and rewrite it', write: 'Write my email' }

/** How much of the warmth is the lamps. The rest comes with the reviews. */
export const LAMPLIGHT = 0.2

export function Landing() {
  useTitle('Free cold email review by six AI reviewers')
  const { me, refresh } = useMe()
  const [draft, setDraft] = useState<Draft>(freshDraft)
  const [lit, setLit] = useState(0)
  const [card, setCard] = useState<Card | null>(null)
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
    Object.assign(typedEarly, { subject: '', body: '', email: '' })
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
  const setBrief = (part: Partial<Draft['brief']>) => change({ ...draft, brief: { ...brief, ...part } })
  const isOn = (id: string) => draft.reviewers.includes(id) && reviewers.findIndex((reviewer) => reviewer.id === id) < lit
  const toggle = (id: string) => {
    const next = draft.reviewers.includes(id) ? draft.reviewers.filter((other) => other !== id) : reviewers.filter((reviewer) => reviewer.id === id || draft.reviewers.includes(reviewer.id)).map((reviewer) => reviewer.id)
    change({ ...draft, reviewers: next })
  }
  const long = tooLong(mode, brief)
  const tryOne = ({ email, instructions }: (typeof examples)['bad']) => setBrief({ email, preferences: { ...brief.preferences, instructions, touch: 'first' } })
  const warmth = (reviewers.filter(({ id }) => isOn(id)).length / reviewers.length) * LAMPLIGHT
  const isEmpty = brief.email.body === '' && brief.email.subject === ''

  return (
    <>
      <Room warmth={warmth} me={me}>
        <div className="opening">
          <h1 tabIndex={-1}>
            Put your <span className="melts">cold</span> email on the table
          </h1>
          <p>Six reviewers, each built from one expert’s published work, mark it up line by line. Then the Council settles the arguments and hands you the version to send.</p>
        </div>

        <form method="post" onSubmit={onSubmit(() => void start(draft, contact))}>
          <Stage
            on={isOn}
            seat={(reviewer) => {
              const chosen = draft.reviewers.includes(reviewer.id)
              return <Seat key={reviewer.id} reviewer={reviewer} on={isOn(reviewer.id)} pressed={chosen} note={reviewer.lens} label={`${reviewer.name}: ${reviewer.lens}. ${chosen ? 'At the table' : 'Not asked'}`} onClick={() => toggle(reviewer.id)} />
            }}
          >
            <div className="presets" role="group" aria-label="Who reads it">
              {presets.map((preset) => (
                <button type="button" key={preset.id} aria-pressed={preset.reviewers.length === draft.reviewers.length && preset.reviewers.every((id) => draft.reviewers.includes(id))} onClick={() => change({ ...draft, reviewers: reviewers.map(({ id }) => id).filter((id) => preset.reviewers.includes(id)) })}>
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="letter" style={{ viewTransitionName: 'letter' }}>
              <fieldset className="modes">
                <legend className="sr-only">What you want</legend>
                {MODES.map((option) => (
                  <label key={option}>
                    <input type="radio" name="mode" value={option} checked={mode === option} onChange={() => change({ ...draft, mode: option, brief: option === 'write' ? withoutExample(brief) : brief })} />
                    <span>{MODE_LABELS[option]}</span>
                  </label>
                ))}
              </fieldset>

              {mode === 'write' ? (
                <div className="asks">
                  <label>
                    What are you offering?
                    <textarea rows={2} required value={brief.sender.offer} onChange={(event) => setBrief({ sender: { ...brief.sender, offer: event.target.value } })} />
                  </label>
                  <label>
                    Who is it for, and what do you know about them?
                    <textarea rows={3} value={brief.recipient.observations} onChange={(event) => setBrief({ recipient: { ...brief.recipient, observations: event.target.value } })} />
                  </label>
                  <label>
                    What should they do next?
                    <textarea rows={1} value={brief.preferences.objective} onChange={(event) => setBrief({ preferences: { ...brief.preferences, objective: event.target.value } })} />
                  </label>
                </div>
              ) : (
                <>
                  <EmailSheet email={brief.email} onChange={(email) => change({ ...draft, brief: withEmail(brief, email) })} placeholder="Paste the email you’re about to send." />
                  {isEmpty && (
                    <p className="try">
                      No email at hand? Try{' '}
                      <button type="button" onClick={() => tryOne(examples.bad)}>
                        a terrible one
                      </button>{' '}
                      or{' '}
                      <button type="button" onClick={() => tryOne(examples.good)}>
                        a good one
                      </button>
                    </p>
                  )}
                </>
              )}
            </div>

            <CardTabs draft={draft} onOpen={setCard} />

            <div className="send">
              <ContactField me={me} value={contact} onChange={setContact} />
              <button className="primary" disabled={!ready || busy || long !== '' || draft.reviewers.length === 0}>
                {draft.reviewers.length === 0 ? 'Turn on a lamp first' : busy ? 'Putting it on the table…' : ACTIONS[mode]}
              </button>
              <label className="check">
                <input type="checkbox" checked={draft.council} onChange={(event) => change({ ...draft, council: event.target.checked })} />
                Let the Council turn their notes into one answer
              </label>
              <TooLong text={long} />
              <p role="alert">{error}</p>
            </div>
          </Stage>
        </form>
        {card !== null && <CardDialog card={card} draft={draft} me={me} onChange={change} onSaved={refresh} onClose={() => setCard(null)} />}
      </Room>

      <div className="below">
        <Sample />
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
              <dd>To the AI model that reviews it and into your own list on this site, so you can come back. Only people with the link can open a result, and you can delete it any time. Your address stays with Hot Metal.</dd>
            </div>
          </dl>
        </section>
        <HotMetal />
      </div>
      <Footer />
    </>
  )
}

const sampleMarks = sample.marks.map(({ reviewer, excerpt }) => ({ excerpt, ink: reviewerOf(reviewer).ink }))

/** One real run, so that visitors see what comes back before they type anything. */
function Sample() {
  return (
    <section className="sample">
      <h2>What went in, and what came back</h2>
      <p>We made up Dana and wrote a bad email on purpose. Each line under it is one reviewer’s pen, and the rewrite is the Council’s, word for word.</p>
      <div className="pair">
        <div className="letter">
          <EmailSheet email={sample.before} marks={sampleMarks} />
        </div>
        <div className="letter">
          <EmailSheet email={sample.after} />
        </div>
      </div>
      <blockquote>{sample.verdict}</blockquote>
    </section>
  )
}

function Rulebooks() {
  const books = useRulebooks()
  const [open, setOpen] = useState(reviewers[0]!.id)
  const book = books.find(({ id }) => id === open)
  const reviewer = reviewers.find(({ id }) => id === open)!
  return (
    <section className="rulebooks" style={{ '--ink': reviewer.ink } as React.CSSProperties}>
      <h2>They don’t agree with each other. That’s the point.</h2>
      <p>Each reviewer reads alone, with a rulebook of their own. Every rule is here, with where it came from.</p>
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
