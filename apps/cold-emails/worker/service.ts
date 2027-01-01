/**
 * The Council for Hot Metal's own app (apps/web), which offers it in its API and to connected assistants. Reached only
 * over a service binding, never from the internet, so the caller has already checked who is asking.
 */
import type { ColdEmailCouncil, ColdEmailCouncilResult, ColdEmailReview, ColdEmailReviewerResult, ColdEmailStarted } from '@hotmetal/shared'
import { WorkerEntrypoint } from 'cloudflare:workers'
import { z } from 'zod'
import { LIMITS, startSchema, type CouncilResult, type ExpertResult, type SessionState } from '../shared/contract'
import { findReviewer, reviewers } from './ai/registry'
import { readSession } from './db/sessions'
import { accountKey, findAccountWorkspace, openAccountWorkspace } from './db/workspaces'
import type { Env } from './env'
import { flush } from './log'
import { Refusal, startSession } from './start'

const text = (max: number) => z.string().trim().max(max, `can have ${max.toLocaleString('en')} characters at most`).default('')

const requestSchema = z.object({
  accountId: z.string().min(1).max(200),
  subject: text(LIMITS.subject),
  body: text(LIMITS.body).pipe(z.string().min(1, 'is the email to review, and is empty')),
  rewrite: z.boolean().default(false),
  offer: text(LIMITS.longField),
  aboutRecipient: text(LIMITS.longField),
  goal: text(LIMITS.field),
  emailType: z.enum(['first', 'follow_up', 'reply']).optional(),
  instructions: text(LIMITS.longField),
})

/** Where the page's own words don't fit an API call. */
const messageOf = ({ code, message }: Refusal, perAccount: string): string => {
  if (code === 'limit_visitor') return `This account has used today's ${perAccount} reviews. Try again tomorrow.`
  if (code === 'too_long') return 'The email and its context are too long together. Shorten offer, aboutRecipient or instructions.'
  return message
}

const REASON: Record<Refusal['status'], (ColdEmailStarted & { ok: false })['reason']> = { 400: 'invalid', 404: 'invalid', 413: 'too_long', 429: 'daily_limit', 503: 'busy' }

export class CouncilService extends WorkerEntrypoint<Env> implements ColdEmailCouncil {
  /** Everyone reads, and the Council answers, as on the page. The same request within ten minutes returns the same review. */
  async startReview(input: unknown): Promise<ColdEmailStarted> {
    const { data, error } = requestSchema.safeParse(input)
    if (error !== undefined) return { ok: false, reason: 'invalid', message: `${error.issues[0]!.path.join('.')} ${error.issues[0]!.message}` }
    const key = await accountKey(data.accountId)
    const request = startSchema.parse({
      mode: data.rewrite ? 'rewrite' : 'review',
      reviewers: reviewers.map(({ id }) => id),
      brief: {
        email: { subject: data.subject, body: data.body },
        sender: { offer: data.offer },
        recipient: { observations: data.aboutRecipient },
        preferences: { objective: data.goal, touch: data.emailType ?? '', instructions: data.instructions },
      },
    })
    try {
      const reviewId = await startSession(this.env, await openAccountWorkspace(this.env.DB, key), request, { hash: key, before: key })
      return { ok: true, reviewId, url: this.urlOf(reviewId) }
    } catch (reason) {
      if (!(reason instanceof Refusal)) throw reason
      return { ok: false, reason: REASON[reason.status], message: messageOf(reason, this.env.DAILY_SESSIONS_PER_ACCOUNT) }
    } finally {
      this.ctx.waitUntil(flush())
    }
  }

  async readReview(accountId: string, reviewId: string): Promise<ColdEmailReview | null> {
    const workspace = await findAccountWorkspace(this.env.DB, await accountKey(accountId))
    const session = workspace === null ? null : await readSession(this.env.DB, reviewId, workspace)
    return session?.mine ? this.describe(session) : null
  }

  private readonly urlOf = (token: string) => `${this.env.PUBLIC_URL}/s/${token}`

  private describe({ token, status, score, council, reviews }: SessionState): ColdEmailReview {
    // Whoever polls gets the whole result once, not what is finished so far every time.
    const finished = status !== 'working'
    return {
      reviewId: token,
      status,
      url: this.urlOf(token),
      score,
      council: { status: council?.status ?? 'failed', result: finished && council?.result ? describeCouncil(council.result) : null },
      reviewers: reviews.map(({ reviewer, status, result }) => {
        const { name, lens } = findReviewer(reviewer) ?? { name: reviewer, lens: '' }
        return { id: reviewer, name, lens, status, score: finished ? (result?.score ?? null) : null, result: finished && result !== null ? describeExpert(result) : null }
      }),
    }
  }
}

const describeExpert = ({ assessment, strengths, findings, missingContext, criticalFlags, email, approach, assumptions }: ExpertResult): ColdEmailReviewerResult => ({
  assessment,
  strengths,
  findings: findings.map(({ ruleId: _, ...finding }) => finding),
  missingContext,
  criticalFlags,
  rewrite: email === null ? null : { ...email, approach, assumptions },
})

const describeCouncil = (result: CouncilResult): ColdEmailCouncilResult => ({
  verdict: result.verdict,
  changeLevel: result.changeLevel,
  strengths: result.strengths,
  priorityChanges: result.priorityChanges.map(({ ruleIds: _, ...change }) => change),
  tradeoffs: result.tradeoffs,
  missingContext: result.missingContext,
  criticalFlags: result.criticalFlags,
  alternativeSubjects: result.alternativeSubjects,
  verifyBeforeSending: result.verifyBeforeSending,
  rewrite: result.email === null ? null : { ...result.email, changes: result.changesExplained },
})
