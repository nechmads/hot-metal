import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'
import { addLead } from '@hotmetal/shared'
import { briefSchema, type Brief, type CouncilResult, type ExpertResult, type Mode, type Usage } from '../shared/contract'
import { chooseModel, openModel, type ModelChoice } from './ai/models'
import { findReviewer } from './ai/registry'
import { runCouncil, runExpert, type RunOptions } from './ai/run'
import { combineScores } from './ai/scoring'
import { addSpending, settleRun } from './db/limits'
import { COUNCIL, failReview, findSession, finishedReviews, finishReview, finishSession, saveProgress, startReview } from './db/sessions'
import { recordLead } from './db/workspaces'
import type { Env } from './env'
import { flush, log } from './log'

/** What a call is taken to cost: reserved for it before it runs, and charged when it failed without saying. */
export const EXPECTED_COST_MICRO_USD = { expert: 110_000, council: 160_000 }

const ONCE_MORE = { retries: { limit: 1, delay: '2 seconds' }, timeout: '5 minutes' } as const
const QUICK = { retries: { limit: 3, delay: '2 seconds' }, timeout: '1 minute' } as const

type Reviewed = { result: ExpertResult | CouncilResult; usage: Usage }

/**
 * One session: every reviewer at once, each in a step of its own, then the Council. It goes on when the visitor leaves.
 * A reviewer who fails twice is marked so, and the rest carries on without them.
 *
 * Cloudflare keeps what steps return for days, so they return no part of the email: a deleted session is gone.
 */
export class CouncilWorkflow extends WorkflowEntrypoint<Env, { token: string }> {
  async run(event: WorkflowEvent<{ token: string }>, step: WorkflowStep): Promise<void> {
    const { token } = event.payload
    const db = this.env.DB

    const plan = await step.do('open', QUICK, async () => {
      const session = await findSession(db, token)
      if (session === null) return null
      const { results } = await db.prepare('SELECT reviewer FROM reviews WHERE session_token = ? AND reviewer != ? ORDER BY position').bind(token, COUNCIL).all<{ reviewer: string }>()
      return { wantsCouncil: session.wants_council === 1, reviewers: results.map(({ reviewer }) => reviewer) }
    })
    if (plan !== null) {
      await Promise.all(
        plan.reviewers.map((id) =>
          this.review(step, token, id, chooseModel(this.env, { reviewer: id }), async (asked, options) => {
            const reviewer = findReviewer(id)
            if (reviewer === undefined) throw new Error(`There is no reviewer "${id}"`)
            return runExpert(reviewer, asked, { ...options, onProgress: async (progress) => void (await saveProgress(db, token, id, progress)) })
          }),
        ),
      )
      if (plan.wantsCouncil) {
        await this.review(step, token, COUNCIL, chooseModel(this.env, 'council'), async (asked, options) => {
          const { done, failed } = await finishedReviews(db, token)
          if (done.length === 0) throw new Error('No reviewer finished')
          return runCouncil({ ...asked, reviews: done, failed }, options)
        })
      }
      await step.do('finish', QUICK, async () => {
        const { done } = await finishedReviews(db, token)
        await finishSession(db, token, done.length > 0 ? 'done' : 'failed', combineScores(done.map(({ result }) => result.score)))
      })
    }
    await step.do('settle', QUICK, async () => void (await settleRun(db, event.instanceId)))
    // Sent once: a second email is worse than none, so this step isn't retried.
    if (plan !== null) await step.do('tell them', { retries: { limit: 0, delay: '1 second' }, timeout: '1 minute' }, () => this.tell(token))
  }

  /** Runs one reviewer, or the Council, and records what came of it. Never throws: the others go on. */
  private async review(
    step: WorkflowStep,
    token: string,
    id: string,
    choice: ModelChoice,
    ask: (asked: { mode: Mode; brief: Brief }, options: RunOptions) => Promise<Reviewed>,
  ): Promise<void> {
    const db = this.env.DB
    try {
      await step.do(id === COUNCIL ? 'council' : `review: ${id}`, ONCE_MORE, async () => {
        const session = await findSession(db, token)
        if (session === null || !(await startReview(db, token, id))) return
        const expected = id === COUNCIL ? EXPECTED_COST_MICRO_USD.council : EXPECTED_COST_MICRO_USD.expert
        const onSpent = async (microUsd: number | null) => void (await addSpending(db, session.run_id, microUsd ?? expected))
        const asked = { mode: session.mode, brief: briefSchema.parse(JSON.parse(session.brief)) }
        await finishReview(db, token, id, await ask(asked, { choice, open: openModel(this.env, choice), onSpent }))
      })
    } catch (reason) {
      const error = reason instanceof Error ? reason : new Error(String(reason))
      log.error('Review failed', { component: 'workflow', operation: id, error })
      await step.do(`failed: ${id}`, QUICK, async () => {
        await failReview(db, token, id, error.message)
        await flush()
      })
    }
  }

  private async tell(token: string): Promise<void> {
    const session = await findSession(this.env.DB, token)
    const email = session?.contact_email ?? null
    if (session === null || email === null) return
    const isNew = await recordLead(this.env.DB, email)
    const { LEADS_SPREADSHEET_ID: spreadsheetId, GOOGLE_SERVICE_ACCOUNT_EMAIL: serviceAccountEmail, GOOGLE_PRIVATE_KEY: privateKey } = this.env
    // The sheet learns only that they used the tool: their drafts and who they write to stay here.
    if (isNew && spreadsheetId && serviceAccountEmail && privateKey) {
      await this.attempt('lead', () => addLead({ googleSheets: { spreadsheetId, serviceAccountEmail, privateKey } }, { email, source: 'cold-email-council', metadata: { mode: session.mode, status: session.status } }))
    }
    await this.attempt('notify', async () => this.env.NOTIFICATIONS?.sendColdEmailCouncilNotification({ email, url: `${this.env.PUBLIC_URL}/s/${token}`, score: session.score, finished: session.status === 'done' }))
    await flush()
  }

  /** The sheet and the email don't depend on each other, so one failing leaves the other alone. */
  private async attempt(operation: string, work: () => Promise<unknown>): Promise<void> {
    try {
      await work()
    } catch (reason) {
      log.error('Could not tell them', { component: 'workflow', operation, error: reason instanceof Error ? reason : new Error(String(reason)) })
    }
  }
}
