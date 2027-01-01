import type { Coverage, Level, Rule, RuleResult, RuleStatus } from '../../shared/contract'

// The rubric every skill file states. It is arithmetic the files define, so the model is never asked to do it.
const WEIGHT: Record<Level, number> = { high: 3, medium: 2, low: 1 }
const CREDIT: Partial<Record<RuleStatus, number>> = { pass: 1, partial: 0.5, fail: 0 }
const PROVISIONAL_UNDER = 0.6

export function scoreRules(rules: readonly Rule[], results: readonly RuleResult[]): { score: number | null; coverage: Coverage } {
  const status = new Map(results.map((result) => [result.ruleId, result.status]))
  let [earned, possible, assessed] = [0, 0, 0]
  for (const rule of rules) {
    const credit = CREDIT[status.get(rule.id) ?? 'unknown']
    if (credit === undefined) continue
    earned += WEIGHT[rule.weight] * credit
    possible += WEIGHT[rule.weight]
    assessed++
  }
  return {
    score: possible === 0 ? null : Math.round((100 * earned) / possible),
    coverage: { assessed, total: rules.length, provisional: assessed < rules.length * PROVISIONAL_UNDER },
  }
}

/** Every reviewer counts the same; those without a score don't count. */
export function combineScores(scores: readonly (number | null)[]): number | null {
  const known = scores.filter((score) => score !== null)
  return known.length === 0 ? null : Math.round(known.reduce((sum, score) => sum + score, 0) / known.length)
}
