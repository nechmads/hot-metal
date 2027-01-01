import { useState, type ReactNode } from 'react'
import type { Action, CouncilResult, ExpertResult, Finding, Level, ReviewState, RuleStatus } from '../../shared/contract'
import { reviewerOf, reviewers, useRulebooks } from '../lib/api'
import { useCopy } from '../lib/browser'

/** What can be done with a suggestion: its words may not be in the email, or not any more. */
export type Fix = { state: 'none' } | { state: 'done'; show?: () => void; undo?: () => void } | { state: 'open'; show: () => void; apply: () => void }

export type FixFor = (change: Pick<Finding, 'excerpt' | 'action' | 'replacement'>) => Fix

interface Suggestion {
  title?: string
  level: Level
  excerpt: string
  reason: string
  suggestion: string
  action: Action
  replacement: string
  after?: ReactNode
}

function Change({ title, level, excerpt, reason, suggestion, action, replacement, after, fix }: Suggestion & { fix: Fix }) {
  const { copied, copy } = useCopy()
  return (
    <li className={`change is-${fix.state}`}>
      <h3>{title ?? suggestion}</h3>
      <p>
        {reason}
        {title && ` ${suggestion}`}
      </p>
      {(excerpt !== '' || replacement !== '') && (
        <div className="swap">
          {excerpt !== '' &&
            (fix.state === 'open' ? (
              <button type="button" className="was" onClick={fix.show} title="Show it in the email">
                {excerpt}
              </button>
            ) : (
              <span className="was">{excerpt}</span>
            ))}
          {replacement !== '' && <span className="now">{replacement}</span>}
        </div>
      )}
      <div className="change-foot">
        {fix.state === 'open' && action !== 'ask' && (
          <button type="button" className="apply" onClick={fix.apply}>
            {action === 'cut' ? 'Cut it' : 'Use this'}
          </button>
        )}
        {fix.state === 'done' && (
          <>
            <span className="applied">Changed</span>
            {fix.show && (
              <button type="button" className="quiet" onClick={fix.show}>
                See it
              </button>
            )}
            {fix.undo && (
              <button type="button" className="quiet" onClick={fix.undo}>
                Undo
              </button>
            )}
          </>
        )}
        {replacement !== '' && (
          <button type="button" className="quiet" onClick={() => copy(replacement, 'it')}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
        {level === 'high' && fix.state !== 'done' && <span className="first">Fix first</span>}
        {after}
      </div>
    </li>
  )
}

function List({ title, items, className }: { title: string; items: readonly string[]; className?: string }) {
  return items.length === 0 ? null : (
    <section className={className}>
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  )
}

function CheckList({ items }: { items: readonly string[] }) {
  return items.length === 0 ? null : (
    <section>
      <h2>Check before you send</h2>
      <ul className="checks">
        {items.map((item) => (
          <li key={item}>
            <label>
              <input type="checkbox" />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}

const LEVEL: Record<CouncilResult['changeLevel'], string> = { none: 'Send it as it is', light: 'A few small changes', substantial: 'What to change first' }

export function CouncilNotes({ result, failed, fixFor, onSelect }: { result: CouncilResult; failed: readonly string[]; fixFor: FixFor; onSelect: (reviewer: string) => void }) {
  const books = useRulebooks()
  const askedFor = (ruleIds: readonly string[]) => reviewers.filter(({ id }) => books.find((book) => book.id === id)?.rules.some((rule) => ruleIds.includes(rule.id)))
  return (
    <>
      {failed.length > 0 && <p className="warning">{failed.map((id) => reviewerOf(id).plate).join(' and ')} couldn’t finish, so the Council worked without {failed.length === 1 ? 'that review' : 'those reviews'}.</p>}
      <List title="Stop and look at this" items={result.criticalFlags} className="flags" />
      <section>
        <h2>{LEVEL[result.changeLevel]}</h2>
        {result.priorityChanges.length === 0 ? (
          <p>The reviewers found nothing that needs changing.</p>
        ) : (
          <ol>
            {result.priorityChanges.map((change) => (
              <Change
                key={change.title}
                {...change}
                level={change.priority}
                fix={fixFor(change)}
                after={
                  <span className="asked" aria-label={`Asked for by ${askedFor(change.ruleIds).map(({ plate }) => plate).join(', ')}`}>
                    {askedFor(change.ruleIds).map(({ id, ink, plate }) => (
                      <i key={id} style={{ background: ink }} title={plate} />
                    ))}
                  </span>
                }
              />
            ))}
          </ol>
        )}
      </section>
      <List title="Keep this" items={result.strengths} />
      {result.tradeoffs.length > 0 && (
        <section className="tradeoffs">
          <h2>Where they disagreed</h2>
          {result.tradeoffs.map((tradeoff) => (
            <article key={tradeoff.issue}>
              <h3>{tradeoff.issue}</h3>
              <ul>
                {tradeoff.positions.map(({ reviewer, view }) => (
                  <li key={reviewer} style={{ '--ink': reviewerOf(reviewer).ink } as React.CSSProperties}>
                    <button type="button" onClick={() => onSelect(reviewer)}>
                      {reviewerOf(reviewer).plate}
                    </button>{' '}
                    {view}
                  </li>
                ))}
              </ul>
              <p>
                <b>The Council:</b> {tradeoff.decision} {tradeoff.reason}
              </p>
            </article>
          ))}
        </section>
      )}
      {result.changesExplained.length > 0 && (
        <section>
          <h2>Why the Council’s version is different</h2>
          <dl className="why">
            {result.changesExplained.map(({ change, why }) => (
              <div key={change}>
                <dt>{change}</dt>
                <dd>{why}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {result.testVariant && (
        <section>
          <h2>The version to test against it</h2>
          <p>
            {result.testVariant.changed} {result.testVariant.hypothesis}
          </p>
        </section>
      )}
      <CheckList items={result.verifyBeforeSending} />
      <List title="Tell them this and the notes get better" items={result.missingContext} />
    </>
  )
}

const STATUS: Record<RuleStatus, string> = { pass: 'Kept', partial: 'Partly', fail: 'Broken', unknown: 'Can’t tell', not_applicable: 'Doesn’t apply' }
const ORDER: RuleStatus[] = ['fail', 'partial', 'unknown', 'pass', 'not_applicable']

export function ReviewerNotes({ review, fixFor }: { review: ReviewState<ExpertResult> & { result: ExpertResult }; fixFor: FixFor }) {
  const { result } = review
  const reviewer = reviewerOf(review.reviewer)
  const book = useRulebooks().find(({ id }) => id === review.reviewer)
  const [whole, setWhole] = useState(false)
  const rules = [...result.ruleResults].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
  const { assessed, total, provisional } = result.coverage
  return (
    <div style={{ '--ink': reviewer.ink } as React.CSSProperties}>
      <section className="reviewer">
        <h2>{reviewer.name}</h2>
        <p>{result.assessment}</p>
        {result.approach && <p>{result.approach}</p>}
        <p>
          {result.score === null ? 'There wasn’t enough to score.' : `${result.score} of 100, from ${assessed} of ${total} rules.`}
          {provisional && ' Too many rules couldn’t be judged without more context, so take the score lightly.'}
        </p>
      </section>
      <List title="Stop and look at this" items={result.criticalFlags} className="flags" />
      {result.findings.length > 0 && (
        <section>
          <h2>What to change</h2>
          <ol>
            {result.findings.map((finding) => (
              <Change key={`${finding.ruleId}${finding.excerpt}`} {...finding} level={finding.severity} fix={fixFor(finding)} />
            ))}
          </ol>
        </section>
      )}
      <List title="Keep this" items={result.strengths} />
      <section className="rules">
        <h2>All {total} rules</h2>
        {(whole ? rules : rules.filter(({ status }) => status === 'fail' || status === 'partial' || status === 'unknown')).map(({ ruleId, status, note }) => {
          const rule = book?.rules.find(({ id }) => id === ruleId)
          const sources = book?.sources.filter(({ id }) => rule?.sources.includes(id)) ?? []
          return (
            <details key={ruleId}>
              <summary>
                <i className={`dot ${status}`} aria-hidden="true" />
                <b>{rule?.title ?? ruleId}</b>
                <span>{STATUS[status]}</span>
              </summary>
              <p>{note}</p>
              {rule && (
                <p>
                  The rule, {ruleId}: {rule.instruction}{' '}
                  {sources.map((source) => (
                    <a key={source.id} href={source.url} target="_blank" rel="noreferrer nofollow">
                      {source.title}
                    </a>
                  ))}
                </p>
              )}
            </details>
          )
        })}
        <button type="button" className="quiet" aria-expanded={whole} onClick={() => setWhole(!whole)}>
          {whole ? 'Show only what needs work' : 'Show the rules it kept'}
        </button>
      </section>
      <CheckList items={result.assumptions} />
      <List title="Tell them this and the notes get better" items={result.missingContext} />
    </div>
  )
}
