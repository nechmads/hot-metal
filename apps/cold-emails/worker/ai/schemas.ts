/** What the models are asked to return. Every field is required: the strictest schemas are the ones providers can enforce. */
import { z } from 'zod'
import { ACTIONS, RULE_STATUSES } from '../../shared/contract'

const level = z.enum(['high', 'medium', 'low'])
const email = z.object({ subject: z.string(), body: z.string() })

const assessmentFields = {
  rule_results: z.array(z.object({ rule_id: z.string(), status: z.enum(RULE_STATUSES), note: z.string() })).describe('One entry for every rule, in rulebook order'),
  findings: z
    .array(z.object({ rule_id: z.string(), severity: level, excerpt: z.string(), reason: z.string(), suggestion: z.string(), action: z.enum(ACTIONS), replacement: z.string() }))
    .describe('The changes that matter most, five at most. Empty when the email needs none'),
  strengths: z.array(z.string()),
  assessment: z.string(),
  missing_context: z.array(z.string()),
  critical_flags: z.array(z.string()),
}

const draftFields = {
  approach: z.string().describe('The angle taken and why, in two sentences at most'),
  email,
  alternatives: z.array(z.object({ subject: z.string(), hypothesis: z.string() })).describe('Up to two other subjects, each with the idea it tests'),
  assumptions: z.array(z.string()),
}

// The order is the order they are written in: a draft is assessed after it exists, an original before it is rewritten.
export const expertSchemas = {
  review: z.object(assessmentFields),
  rewrite: z.object({ ...assessmentFields, ...draftFields }),
  write: z.object({ ...draftFields, ...assessmentFields }),
}

export type RawExpert = z.infer<(typeof expertSchemas)['review']> & Partial<z.infer<(typeof expertSchemas)['rewrite']>>

export const councilSchema = z.object({
  verdict: z.string(),
  change_level: z.enum(['none', 'light', 'substantial']),
  strengths: z.array(z.string()),
  priority_changes: z.array(
    z.object({
      priority: level,
      title: z.string(),
      excerpt: z.string(),
      reason: z.string(),
      suggestion: z.string(),
      action: z.enum(ACTIONS),
      replacement: z.string(),
      rule_ids: z.array(z.string()),
    }),
  ),
  tradeoffs: z.array(
    z.object({
      issue: z.string(),
      positions: z.array(z.object({ reviewer: z.string(), view: z.string() })),
      decision: z.string(),
      reason: z.string(),
    }),
  ),
  critical_flags: z.array(z.string()),
  missing_context: z.array(z.string()),
  email: email.nullable(),
  changes_explained: z.array(z.object({ change: z.string(), why: z.string() })),
  alternative_subjects: z.array(z.string()),
  test_variant: z.object({ email, changed: z.string(), hypothesis: z.string() }).nullable(),
  verify_before_sending: z.array(z.string()),
})

export type RawCouncil = z.infer<typeof councilSchema>
