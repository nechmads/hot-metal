/** What code checks in the models' answers before anyone sees them: rule IDs, quotes, subjects, numbers and scores. */
import type { Action, Brief, CouncilResult, Email, ExpertResult, Finding, Mode, Rule, RuleResult } from '../../shared/contract'
import { findQuote, locate } from '../../shared/text'
import type { RawCouncil, RawExpert } from './schemas'
import { scoreRules } from './scoring'

const clean = (list: readonly string[] | undefined): string[] => (list ?? []).map((item) => item.trim()).filter(Boolean)

/** Whether the quoted words are in the email. What isn't there can't be marked on it, or replaced. */
const isQuoted = (email: Email | null, excerpt: string): boolean =>
  email !== null && (findQuote(email.body, excerpt) !== null || findQuote(email.subject, excerpt) !== null)

/** "Re:" and its relatives: "RE[2]:", "Fwd:", and what German, French, Scandinavian and Dutch mail programs write. */
const THREAD = /^\s*((re|fwd?|aw|wg|tr|rv|sv|vs|antw|res|enc)\s*(\[\d+\]|\(\d+\))?\s*[:\uFF1A]\s*)+/i

/** A subject can't pretend to be part of a thread, unless the sender's own already is and this is not a first email. */
export function honestSubject(subject: string, brief: Brief): string {
  const inThread = THREAD.test(brief.email.subject) && ['follow_up', 'reply'].includes(brief.preferences.touch)
  return inThread ? subject.trim() : subject.replace(THREAD, '').trim()
}

/** Only what can be done as it stands: cutting needs words to cut, and replacing needs words to put there. */
export function doable(action: Action, excerpt: string, replacement: string): Pick<Finding, 'action' | 'replacement'> {
  if (action === 'replace' && replacement !== '') return { action, replacement }
  return { action: action === 'cut' && excerpt !== '' ? 'cut' : 'ask', replacement: '' }
}

const draft = (email: { subject: string; body: string } | null | undefined, brief: Brief): Email | null =>
  email == null || email.body.trim() === '' ? null : { subject: honestSubject(email.subject, brief), body: email.body.trim() }

/** Numbers in written text that are nowhere in the brief. The model is told not to invent any; this is what catches it. */
export function unsupportedNumbers(written: readonly string[], brief: Brief): string[] {
  const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)*/g)?.map((number) => number.replace(/,/g, '')) ?? []
  const { wantVariant: _, ...preferences } = brief.preferences
  const known = new Set(numbers([brief.email, brief.sender, brief.recipient, preferences].flatMap((part) => Object.values(part)).join(' ')))
  const text = written.join(' \n ').replace(/\[[^\]]*\]/g, ' ')
  return [...new Set(numbers(text))].filter((number) => !known.has(number))
}

const wordsOf = (email: Email | null): string[] => (email === null ? [] : [email.subject, email.body])

const numberWarnings = (written: readonly string[], brief: Brief): string[] =>
  unsupportedNumbers(written, brief).map((number) => `The number ${number} is not in anything you told us. Check it or take it out.`)

export function checkExpert(raw: RawExpert, { mode, brief, rules }: { mode: Mode; brief: Brief; rules: readonly Rule[] }): ExpertResult {
  const given = new Map(raw.rule_results.map((result) => [result.rule_id, result]))
  const ruleResults = rules.map((rule): RuleResult => {
    const result = given.get(rule.id)
    return { ruleId: rule.id, status: result?.status ?? 'unknown', note: result?.note.trim() ?? 'The reviewer did not report on this rule.' }
  })
  const email = mode === 'review' ? null : draft(raw.email, brief)
  const assessed = mode === 'write' ? email : brief.email
  const alternatives = (raw.alternatives ?? []).slice(0, 3).map((item) => ({ subject: honestSubject(item.subject, brief), hypothesis: item.hypothesis.trim() }))
  const findings = raw.findings
      .filter((finding) => rules.some((rule) => rule.id === finding.rule_id))
      .slice(0, 5)
      .map((finding) => {
        const excerpt = isQuoted(assessed, finding.excerpt) ? finding.excerpt.trim() : ''
        return {
          ruleId: finding.rule_id,
          severity: finding.severity,
          excerpt,
          reason: finding.reason.trim(),
          suggestion: finding.suggestion.trim(),
          ...doable(finding.action, excerpt, honestSubject(finding.replacement, brief)),
        }
      })
  return {
    assessment: raw.assessment.trim(),
    ...scoreRules(rules, ruleResults),
    ruleResults,
    strengths: clean(raw.strengths),
    findings,
    missingContext: clean(raw.missing_context),
    assumptions: [...clean(raw.assumptions), ...numberWarnings([...wordsOf(email), ...alternatives.map(({ subject }) => subject), ...findings.map(({ replacement }) => replacement)], brief)],
    criticalFlags: clean(raw.critical_flags),
    email,
    approach: raw.approach?.trim() ?? '',
    alternatives,
  }
}

export function checkCouncil(
  raw: RawCouncil,
  { mode, brief, reviewers, ruleIds, score }: { mode: Mode; brief: Brief; reviewers: readonly string[]; ruleIds: ReadonlySet<string>; score: number | null },
): CouncilResult {
  const email = mode === 'review' ? null : draft(raw.email, brief)
  const assessed = mode === 'write' ? email : brief.email
  const variant = brief.preferences.wantVariant ? draft(raw.test_variant?.email, brief) : null
  const taken: { start: number; end: number; field: 'body' | 'subject' }[] = []
  /** Quoted in the email, and not in words another change already replaces. */
  const claim = (excerpt: string): string => {
    const place = assessed === null ? null : locate(assessed, excerpt)
    if (place === null || taken.some((other) => other.field === place.field && place.start < other.end && other.start < place.end)) return ''
    taken.push(place)
    return excerpt.trim()
  }
  const priorityChanges = raw.priority_changes.slice(0, 5).map((change) => {
    const excerpt = claim(change.excerpt)
    return {
      priority: change.priority,
      title: change.title.trim(),
      excerpt,
      reason: change.reason.trim(),
      suggestion: change.suggestion.trim(),
      ...doable(change.action, excerpt, honestSubject(change.replacement, brief)),
      ruleIds: [...new Set(change.rule_ids)].filter((id) => ruleIds.has(id)),
    }
  })
  const alternativeSubjects = clean(raw.alternative_subjects.map((subject) => honestSubject(subject, brief))).slice(0, 4)
  return {
    verdict: raw.verdict.trim(),
    changeLevel: raw.change_level,
    score,
    strengths: clean(raw.strengths),
    priorityChanges,
    tradeoffs: raw.tradeoffs
      // Only reviewers who finished have a view.
      .map((tradeoff) => ({ ...tradeoff, positions: tradeoff.positions.filter((position) => reviewers.includes(position.reviewer)) }))
      .filter((tradeoff) => tradeoff.positions.length > 1),
    criticalFlags: clean(raw.critical_flags),
    missingContext: clean(raw.missing_context),
    email,
    changesExplained: raw.changes_explained.slice(0, 6),
    alternativeSubjects,
    testVariant: variant === null || raw.test_variant === null ? null : { email: variant, changed: raw.test_variant.changed.trim(), hypothesis: raw.test_variant.hypothesis.trim() },
    verifyBeforeSending: [...clean(raw.verify_before_sending), ...numberWarnings([...wordsOf(email), ...wordsOf(variant), ...alternativeSubjects, ...priorityChanges.map(({ replacement }) => replacement)], brief)],
  }
}
