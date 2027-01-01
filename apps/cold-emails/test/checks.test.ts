import { describe, expect, it } from 'vitest'
import { briefSchema, type Rule, type RuleStatus } from '../shared/contract'
import { diffWords, findQuote, locate, replaceQuote } from '../shared/text'
import { honestSubject, unsupportedNumbers } from '../worker/ai/check'
import { addUsage, chooseModel, costMicroUsd, openModel } from '../worker/ai/models'
import { readProgress } from '../worker/ai/run'
import { reviewers } from '../worker/ai/registry'
import { combineScores, scoreRules } from '../worker/ai/scoring'
import { networkOf } from '../worker/db/limits'

const rule = (id: string, weight: Rule['weight']): Rule => ({ id, weight, grounding: '', title: '', instruction: '', sources: [] })
const rules = [rule('a', 'high'), rule('b', 'medium'), rule('c', 'low'), rule('d', 'high'), rule('e', 'high')]
const results = (...statuses: RuleStatus[]) => statuses.map((status, index) => ({ ruleId: rules[index]!.id, status, note: '' }))

describe('scoring', () => {
  it('weighs rules, and leaves out what could not be assessed', () => {
    // (3×1 + 2×0.5 + 1×0) / 6
    expect(scoreRules(rules, results('pass', 'partial', 'fail', 'unknown', 'not_applicable'))).toEqual({ score: 67, coverage: { assessed: 3, total: 5, provisional: false } })
  })
  it('is provisional under 60% coverage, and absent without any', () => {
    expect(scoreRules(rules, results('pass', 'pass')).coverage.provisional).toBe(true)
    expect(scoreRules(rules, [])).toEqual({ score: null, coverage: { assessed: 0, total: 5, provisional: true } })
  })
  it('averages reviewers equally, without those who have no score', () => {
    expect(combineScores([80, null, 61])).toBe(71)
    expect(combineScores([null])).toBeNull()
  })
})

describe('quotes', () => {
  const body = 'Hi Dana,\n\nWe’re the  market leader — really.\nBye'
  it('are found whatever their quotes, dashes and spaces look like', () => {
    const span = findQuote(body, "we're the market leader - really.")!
    expect(body.slice(span.start, span.end)).toBe('We’re the  market leader — really.')
    expect(findQuote(body, 'market follower')).toBeNull()
    expect(findQuote(body, '  ')).toBeNull()
  })
  it('are replaced in place, and deleted without leaving a gap', () => {
    expect(replaceQuote(body, 'Hi Dana,', 'Dana,')).toMatch(/^Dana,\n\nWe/)
    expect(replaceQuote('One. Two. Three.', 'Two.', '')).toBe('One. Three.')
    expect(replaceQuote(body, 'nothing', 'x')).toBeNull()
  })
  it('are looked for in the subject first when they are all of it', () => {
    const email = { subject: 'Marathon!', body: 'Congrats on the marathon! We do returns.' }
    expect([locate(email, 'Marathon!')?.field, locate(email, 'We do returns.')?.field, locate(email, 'nowhere')]).toEqual(['subject', 'body', null])
  })
  it('are compared word by word', () => {
    expect(diffWords('a b c', 'a x c')).toEqual([
      { text: 'a ', kind: 'same' },
      { text: 'b', kind: 'removed' },
      { text: 'x', kind: 'added' },
      { text: ' c', kind: 'same' },
    ])
  })
})

describe('what a written email may not do', () => {
  const brief = briefSchema.parse({ email: { subject: 'Hello', body: 'I spent 10 years on this, for 1,200 shops.' }, sender: { proof: 'Cut errors by 12%' } })
  it('pretend to be a thread', () => {
    expect(honestSubject('Re: FW: our chat', brief)).toBe('our chat')
    for (const subject of ['Re[2]: our chat', 'RE：our chat', 'SV: our chat', 'Fwd : Re: our chat']) expect(honestSubject(subject, brief)).toBe('our chat')
    expect(honestSubject('Regarding returns', brief)).toBe('Regarding returns')
    const thread = briefSchema.parse({ email: { subject: 'Re: depots', body: 'x' }, preferences: { touch: 'follow_up' } })
    expect(honestSubject('Re: depots', thread)).toBe('Re: depots')
    expect(honestSubject('Re: depots', briefSchema.parse({ ...thread, preferences: { touch: 'first' } }))).toBe('depots')
  })
  it('bring numbers nobody gave, without a warning', () => {
    expect(unsupportedNumbers(['12% fewer errors', '10 years, 1200 shops, [3] hours, 50% faster'], brief)).toEqual(['50'])
  })
})

describe('models', () => {
  it('can be set for everyone, for one reviewer and for the Council', () => {
    const env = { EXPERT_MODEL: 'openai:a', REVIEWER_MODELS: '{"braun":"google:b"}', COUNCIL_MODEL: 'anthropic:c' }
    expect([chooseModel(env, { reviewer: 'braun' }).id, chooseModel(env, { reviewer: 'ogilvy' }).id, chooseModel(env, 'council').id]).toEqual(['google:b', 'openai:a', 'anthropic:c'])
    expect(() => openModel({}, chooseModel({}, 'council'))).toThrow('ANTHROPIC_API_KEY is not set')
    expect(() => openModel({}, { ...chooseModel({}, 'council'), id: 'nonsense' })).toThrow('is not a model')
    for (const id of ['openai:x', 'google:x']) expect(openModel({ OPENAI_API_KEY: 'k', GOOGLE_GENERATIVE_AI_API_KEY: 'k' }, { ...chooseModel({}, 'council'), id }).model).toMatchObject({ modelId: 'x' })
  })
  it('are priced by the configuration, and never guessed', () => {
    const usage = { inputTokens: 10_000, outputTokens: 1_000, cacheReadTokens: 8_000, cacheWriteTokens: 1_000 }
    expect(costMicroUsd('anthropic:claude-opus-5-6', usage)).toBe(1_000 * 4 + 8_000 * 0.2 + 1_000 * 5 + 1_000 * 20)
    expect(costMicroUsd('openai:unpriced', usage)).toBeNull()
    expect(addUsage([{ ...usage, costMicroUsd: 1 }, { ...usage, costMicroUsd: null }])).toMatchObject({ inputTokens: 20_000, costMicroUsd: null })
  })
})

it('counts an IPv6 user by their network', () => {
  expect(networkOf('2001:db8:1:2:aaaa::1')).toBe(networkOf('2001:0db8:0001:0002:ffff:1:2:3'))
  expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0')
  expect(networkOf('192.0.2.7')).toBe('192.0.2.7')
})

it('reads rules and quotes from an answer that is half written', async () => {
  const half = '{"rule_results":[{"rule_id":"BR-01","status":"pass","note":"ok"},{"rule_id":"BR-02","status":"fa'
  expect(await readProgress(half, reviewers[0]!)).toEqual({ rules: [{ ruleId: 'BR-01', status: 'pass' }], findings: [] })
  const more = '{"rule_results":[],"findings":[{"rule_id":"BR-01","severity":"high","excerpt":"Hi there","reason":"Ge'
  expect((await readProgress(more, reviewers[0]!)).findings).toEqual([{ ruleId: 'BR-01', excerpt: 'Hi there', severity: 'high' }])
})
