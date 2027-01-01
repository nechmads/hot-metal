/** One call per reviewer, then one for the Council. Nothing here knows about the database or HTTP, so the evals run it too. */
import { APICallError, Output, parsePartialJson, streamText, type LanguageModel } from 'ai'
import type { z } from 'zod'
import type { Brief, CouncilResult, ExpertResult, Mode, ReviewProgress, Usage } from '../../shared/contract'
import { checkCouncil, checkExpert } from './check'
import { costMicroUsd, type ModelChoice } from './models'
import { councilInstructions, expertInstructions, findReviewer, type Reviewer } from './registry'
import { councilSchema, expertSchemas, type RawExpert } from './schemas'
import { combineScores } from './scoring'

const TIMEOUT_MS = 240_000
const PROGRESS_EVERY_MS = 900

export interface OpenModel {
  model: LanguageModel
  providerOptions: Record<string, Record<string, never>>
}

export interface RunOptions {
  choice: ModelChoice
  open: OpenModel
  /** Told what each call cost, one that failed included. Null when that isn't known. */
  onSpent?: (microUsd: number | null) => Promise<void>
}

/** The brief both the reviewers and the Council get. Empty fields are left out, so that what is missing looks missing. */
function briefForModel(mode: Mode, brief: Brief): Record<string, unknown> {
  const filled = (part: object) => Object.fromEntries(Object.entries(part).filter(([, value]) => value !== '' && value !== false))
  const { wantVariant, touch, ...preferences } = brief.preferences
  return {
    mode: mode === 'rewrite' ? 'both' : mode,
    original_email: mode === 'write' ? null : brief.email,
    sender: filled(brief.sender),
    recipient: filled(brief.recipient),
    preferences: { ...filled(preferences), email_type: touch || 'not stated', want_variant: wantVariant },
  }
}

async function ask<T>(schema: z.ZodType<T>, instructions: string, material: object, { choice, open, onSpent }: RunOptions, onText?: (text: string) => Promise<void>): Promise<{ output: T; usage: Usage }> {
  let failure: unknown
  let usage: Usage | null = null
  const result = streamText({
    model: open.model,
    instructions: { role: 'system', content: instructions, providerOptions: { anthropic: { cacheControl: { type: 'ephemeral' } } } },
    prompt: JSON.stringify(material, null, 1),
    output: Output.object({ schema }),
    maxOutputTokens: choice.maxOutputTokens,
    providerOptions: open.providerOptions,
    abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    maxRetries: 2,
    onError: ({ error }) => {
      failure = error
    },
  })
  try {
    let text = ''
    let reported = Date.now()
    for await (const delta of result.textStream) {
      text += delta
      if (onText !== undefined && Date.now() - reported >= PROGRESS_EVERY_MS) {
        reported = Date.now()
        // Only for show: an answer that is being paid for doesn't stop because it couldn't be shown yet.
        await onText(text).catch(() => undefined)
      }
    }
    // The stream ends quietly when the call fails: this is the reason, where there is one.
    if (failure !== undefined) throw failure
    const used = await result.usage
    const tokens = {
      inputTokens: used.inputTokens ?? 0,
      outputTokens: used.outputTokens ?? 0,
      cacheReadTokens: used.inputTokenDetails.cacheReadTokens ?? 0,
      cacheWriteTokens: used.inputTokenDetails.cacheWriteTokens ?? 0,
    }
    usage = { ...tokens, costMicroUsd: costMicroUsd(choice.id, tokens) }
    // Read last: it throws when the answer doesn't fit the schema, and by then it has been paid for.
    return { output: (await result.output) as T, usage }
  } catch (error) {
    // Refused before it began: nothing was generated, and nothing is charged.
    if (APICallError.isInstance(error)) usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costMicroUsd: 0 }
    throw error
  } finally {
    await onSpent?.(usage === null ? null : usage.costMicroUsd)
  }
}

/** What can already be shown of an answer that is still being written. */
export async function readProgress(text: string, reviewer: Reviewer): Promise<ReviewProgress> {
  const { value } = await parsePartialJson(text)
  const partial = (value ?? {}) as Partial<RawExpert>
  const known = new Set(reviewer.skill.rules.map((rule) => rule.id))
  const statuses = new Set<unknown>(['pass', 'partial', 'fail', 'unknown', 'not_applicable'])
  return {
    rules: (partial.rule_results ?? [])
      .filter((result) => known.has(result?.rule_id) && statuses.has(result.status))
      .map((result) => ({ ruleId: result.rule_id, status: result.status })),
    // Its reason has begun, so the excerpt before it is whole.
    findings: (partial.findings ?? [])
      .filter((finding) => known.has(finding?.rule_id) && typeof finding.reason === 'string' && finding.excerpt !== '')
      .map((finding) => ({ ruleId: finding.rule_id, excerpt: finding.excerpt, severity: finding.severity })),
  }
}

export async function runExpert(
  reviewer: Reviewer,
  { mode, brief }: { mode: Mode; brief: Brief },
  options: RunOptions & { onProgress?: (progress: ReviewProgress) => Promise<void> },
): Promise<{ result: ExpertResult; usage: Usage }> {
  const { onProgress } = options
  const { output, usage } = await ask<RawExpert>(
    expertSchemas[mode] as z.ZodType<RawExpert>,
    expertInstructions(reviewer),
    briefForModel(mode, brief),
    options,
    onProgress && (async (text) => onProgress(await readProgress(text, reviewer))),
  )
  return { result: checkExpert(output, { mode, brief, rules: reviewer.skill.rules }), usage }
}

export async function runCouncil(
  { mode, brief, reviews, failed }: { mode: Mode; brief: Brief; reviews: readonly { reviewer: string; result: ExpertResult }[]; failed: readonly string[] },
  options: RunOptions,
): Promise<{ result: CouncilResult; usage: Usage }> {
  const name = (id: string) => `${id} (${findReviewer(id)?.skill.id ?? id})`
  const material = {
    ...briefForModel(mode, brief),
    execution: 'independent_parallel',
    reviews: reviews.map(({ reviewer, result }) => {
      const rules = findReviewer(reviewer)?.skill.rules ?? []
      return {
        reviewer,
        framework: findReviewer(reviewer)?.skill.id,
        score: result.score,
        coverage: result.coverage,
        assessment: result.assessment,
        strengths: result.strengths,
        // What it passed is in the strengths; sending fifteen rules each would bury what matters.
        rules_not_met: result.ruleResults
          .filter((rule) => rule.status === 'fail' || rule.status === 'partial')
          .map((rule) => ({ rule_id: rule.ruleId, rule: rules.find(({ id }) => id === rule.ruleId)?.title, status: rule.status, note: rule.note })),
        findings: result.findings,
        missing_context: result.missingContext,
        critical_flags: result.criticalFlags,
        ...(result.email === null ? {} : { approach: result.approach, email: result.email, assumptions: result.assumptions }),
      }
    }),
    did_not_finish: failed.map(name),
  }
  const { output, usage } = await ask(councilSchema, councilInstructions(), material, options)
  const ids = new Set(reviews.flatMap(({ reviewer }) => findReviewer(reviewer)?.skill.rules.map((rule) => rule.id) ?? []))
  const score = combineScores(reviews.map(({ result }) => result.score))
  return { result: checkCouncil(output, { mode, brief, reviewers: reviews.map(({ reviewer }) => reviewer), ruleIds: ids, score }), usage }
}
