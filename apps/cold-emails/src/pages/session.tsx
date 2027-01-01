import { useEffect, useMemo, useRef, useState } from 'react'
import type { Email, Me, ReviewState, ExpertResult, RuleStatus, SessionState } from '../../shared/contract'
import { navigate, reviewerOf, useMe, useSession, type RequestError } from '../lib/api'
import { glide, useHeadline, useSeconds, useTitle } from '../lib/browser'
import { Seat } from '../table/lamp'
import { EmailSheet, Room, type Mark } from '../table/letter'
import { Stage } from '../table/stage'
import { Waiting } from '../table/waiting'
import { Footer, To } from './frame'
import { LAMPLIGHT } from './landing'
import { Result } from './result'
import { useStart } from './start'

const SLOW_AFTER_SECONDS = 150
const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six']
const say = (n: number): string => NUMBERS[n] ?? String(n)

const TITLES: Record<SessionState['status'], (session: SessionState) => string> = {
  working: () => 'Reading…',
  done: ({ score }) => (score === null ? 'Your result' : `${score} of 100`),
  failed: () => 'Couldn’t finish',
}

export function SessionPage({ token }: { token: string }) {
  const { session, error } = useSession(token)
  const { me, refresh } = useMe()
  const [shown, setShown] = useState<SessionState | null>(null)

  // The lamps glide from around the letter to their places beside it when the last word is in.
  const status = useRef<string>(undefined)
  useEffect(() => {
    if (session === null) return setShown(null)
    const ended = status.current === 'working' && session.status !== 'working'
    status.current = session.status
    if (ended) {
      glide(() => setShown(session))
      refresh()
    } else setShown(session)
  }, [session])

  useHeadline(shown?.status)
  useTitle(shown === null ? '' : TITLES[shown.status](shown))

  if (error?.status === 404) return <Missing me={me} message={error.message} />
  if (shown === null || shown.token !== token) {
    return (
      <Room warmth={LAMPLIGHT} me={me}>
        <div className="opening">{error && <p role="alert">{error.message}</p>}</div>
      </Room>
    )
  }
  if (shown.status === 'working') return <Working session={shown} me={me} error={error} />
  if (shown.status === 'failed') return <Failed session={shown} me={me} />
  return (
    <>
      <Result key={token} session={shown} me={me} />
      <Footer />
    </>
  )
}

const statusesOf = (review: ReviewState<ExpertResult>): RuleStatus[] => (review.result?.ruleResults ?? review.progress.rules).map(({ status }) => status)
const isOver = (review: ReviewState<unknown>) => review.status === 'done' || review.status === 'failed'

function Working({ session, me, error }: { session: SessionState; me: Me; error: RequestError | null }) {
  const { reviews, council, mode, brief } = session
  const over = reviews.filter(isOver).length
  const seconds = useSeconds(session.createdAt)
  const marks = useMemo<Mark[]>(
    () => reviews.flatMap((review) => (review.result?.findings ?? review.progress.findings).map(({ excerpt }) => ({ excerpt, ink: reviewerOf(review.reviewer).ink }))),
    [reviews],
  )
  const done = reviews.filter(({ status }) => status === 'done').length
  const gathering = over === reviews.length && done > 0 && council !== null
  const atWork = reviews.filter((review) => (gathering ? review.status === 'done' : !isOver(review)))
  const many = reviews.length > 1
  const canLeave = session.mine && me.contactEmail !== null ? ' You can close the page: we’ll email you when it’s ready.' : ''
  const headline =
    gathering
      ? 'The Council is putting it all together'
      : over > 0
        ? `${say(over)} of ${say(reviews.length).toLowerCase()} ${over === 1 ? 'is' : 'are'} done`
        : mode === 'write'
          ? many
            ? `${say(reviews.length)} reviewers are writing your email`
            : `${reviewerOf(reviews[0]!.reviewer).plate} is writing your email`
          : many
            ? `${say(reviews.length)} reviewers are reading your email`
            : `${reviewerOf(reviews[0]!.reviewer).plate} is reading your email`

  return (
    <Room warmth={LAMPLIGHT + (1 - LAMPLIGHT) * (over / reviews.length)} me={me}>
      <div className="opening">
        <Waiting doing={gathering ? 'gathering' : mode === 'write' ? 'writing' : 'reading'} inks={(atWork.length > 0 ? atWork : reviews).map(({ reviewer }) => reviewerOf(reviewer).ink)} calm={done * 2 >= reviews.length} />
        <h1 tabIndex={-1} aria-live="polite">{headline}</h1>
        <p>
          {error
            ? 'We lost the connection for a moment. The reviewers haven’t.'
            : seconds > SLOW_AFTER_SECONDS
              ? `This one is taking longer than usual.${canLeave}`
              : `It takes about a minute.${canLeave}`}
        </p>
      </div>
      <Stage
        on={(id) => reviews.some((review) => review.reviewer === id && review.status !== 'failed')}
        seat={(reviewer) => {
          const review = reviews.find((one) => one.reviewer === reviewer.id)
          const note =
            review === undefined
              ? 'Not asked'
              : review.status === 'done'
                ? review.result?.score == null
                  ? 'Done'
                  : `Gives it ${review.result.score}`
                : review.status === 'failed'
                  ? 'Couldn’t finish'
                  : review.progress.rules.length >= 15
                    ? 'Making notes'
                    : review.progress.rules.length > 0
                      ? `Rule ${review.progress.rules.length} of 15`
                      : mode === 'write' && review.status === 'working'
                        ? 'Writing'
                        : 'Reading'
          return <Seat key={reviewer.id} reviewer={reviewer} on={review !== undefined && review.status !== 'failed'} rules={review && statusesOf(review)} note={note} label={`${reviewer.name}: ${note}`} />
        }}
      >
        <div className="letter is-being-read" style={{ viewTransitionName: 'letter' }}>
          {mode === 'write' ? (
            <dl className="brief">
              {(
                [
                  ['You offer', brief.sender.offer],
                  ['It’s for', [brief.recipient.name, brief.recipient.role, brief.recipient.company, brief.recipient.observations].filter(Boolean).join(', ')],
                  ['They should', brief.preferences.objective || brief.preferences.cta],
                  ['Also', brief.preferences.instructions],
                ] as const
              )
                .filter(([, text]) => text !== '')
                .map(([label, text]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
            </dl>
          ) : (
            <EmailSheet email={brief.email as Email} marks={marks} />
          )}
        </div>
      </Stage>
    </Room>
  )
}

function Failed({ session, me }: { session: SessionState; me: Me }) {
  const { busy, error, start } = useStart((token) => navigate(`/s/${token}`))
  const again = () => void start({ mode: session.mode, reviewers: session.reviews.map(({ reviewer }) => reviewer), brief: session.brief }, '')
  return (
    <Room warmth={0} me={me}>
      <div className="opening">
        <h1 tabIndex={-1}>That didn’t work</h1>
        <p>None of the reviewers could finish. Your email is safe, and trying again usually works.</p>
        {session.mine ? (
          <button type="button" className="primary" disabled={busy} onClick={again}>
            {busy ? 'Sending…' : 'Try again'}
          </button>
        ) : (
          <To href="/" className="primary">
            Start a new one
          </To>
        )}
        <p role="alert">{error}</p>
      </div>
    </Room>
  )
}

export function Missing({ me, message }: { me: Me; message: string }) {
  useHeadline('missing')
  return (
    <Room warmth={0} me={me}>
      <div className="opening">
        <h1 tabIndex={-1}>There’s nothing here</h1>
        <p>{message}</p>
        <To href="/" className="primary">
          Test an email
        </To>
      </div>
    </Room>
  )
}

