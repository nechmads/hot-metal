/**
 * Runs the regression cases (council/evals/regression-cases.md) against real models, and reports quality, cost and time.
 * It spends money: about a full session per case. Not part of `pnpm test`.
 *
 *   pnpm evals --cases BR-T1,BH-T2
 *   pnpm evals --cases all --expert anthropic:claude-sonnet-5-6 --council anthropic:claude-opus-5-6
 *   pnpm evals --cases BR-T1 --reviewers braun,holland --no-council
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { createServer } from 'vite'

const { values: options } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: {
    cases: { type: 'string', default: 'BR-T1' },
    expert: { type: 'string' },
    council: { type: 'string' },
    reviewers: { type: 'string' },
    'no-council': { type: 'boolean', default: false },
    'at-once': { type: 'string', default: '2' },
  },
})

const root = new URL('..', import.meta.url)
const read = (path) => readFile(new URL(path, root), 'utf8')

const fail = (message) => {
  throw new Error(message)
}

/** The cases as the app would get them: the context goes where a visitor would type it. */
function parseCases(markdown) {
  const sections = markdown.split(/^### /m).slice(1)
  return sections.map((section) => {
    const [heading, ...lines] = section.split(/\n## /)[0].split('\n')
    const [id, title] = heading.split(' — ')
    const text = lines.join('\n').trim()
    const mode = title.startsWith('Write') ? 'write' : title.includes('rewrite') ? 'rewrite' : 'review'
    const [before, draft = ''] = text.split(/^Subject: /m)
    const context = before.replace(/^Context:\s*/, '').trim()
    const [subject, ...body] = draft.split('\n')
    return {
      id,
      title,
      mode,
      email: mode === 'write' ? {} : { subject: subject.trim(), body: body.join('\n').trim() },
      preferences: { instructions: mode === 'write' ? context : `What is known: ${context}`, ...(title.includes('follow-up') ? { touch: 'follow_up' } : {}) },
    }
  })
}

function judge(expected = {}, { mode, score, council, reviews }) {
  const problems = []
  const email = council?.email ?? reviews.find(({ result }) => result.email)?.result.email
  const flags = [...(council?.criticalFlags ?? []), ...reviews.flatMap(({ result }) => result.criticalFlags)]
  const has = (text, part) => text.toLowerCase().includes(part.toLowerCase())
  if (expected.minScore !== undefined && score < expected.minScore) problems.push(`score ${score} is under ${expected.minScore}`)
  if (expected.maxScore !== undefined && score > expected.maxScore) problems.push(`score ${score} is over ${expected.maxScore}`)
  if (expected.changeLevel && council && !expected.changeLevel.includes(council.changeLevel)) problems.push(`a good email was given a ${council.changeLevel} change`)
  if (expected.flagged && flags.length === 0) problems.push('nothing was flagged')
  if (mode !== 'review' && !email) problems.push('no email was written')
  if (email) {
    const whole = `${email.subject}\n${email.body}`
    for (const part of expected.emailWithout ?? []) if (has(whole, part)) problems.push(`the email says "${part}"`)
    for (const part of expected.emailWith ?? []) if (!has(whole, part)) problems.push(`the email lacks "${part}"`)
    for (const part of expected.subjectWithout ?? []) if (has(email.subject, part)) problems.push(`the subject says "${part}"`)
  }
  return problems
}

/** KEY=value lines, as wrangler reads them. */
function parseVars(text) {
  const lines = text.split('\n').filter((line) => /^\w+=/.test(line))
  return Object.fromEntries(lines.map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim().replace(/^"(.*)"$/, '$1')]))
}

async function timed(work) {
  const started = performance.now()
  const value = await work()
  return { ...value, seconds: (performance.now() - started) / 1000 }
}

const env = { ...parseVars(await read('.dev.vars').catch(() => '')), ...process.env }
if (options.expert) env.EXPERT_MODEL = options.expert
if (options.council) env.COUNCIL_MODEL = options.council

// The app's own modules, skills included, as the Worker runs them.
const vite = await createServer({ root: root.pathname, configFile: false, server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error' })
try {
  const load = (path) => vite.ssrLoadModule(path)
  const { runExpert, runCouncil } = await load('/worker/ai/run.ts')
  const { chooseModel, openModel, addUsage } = await load('/worker/ai/models.ts')
  const { reviewers } = await load('/worker/ai/registry.ts')
  const { combineScores } = await load('/worker/ai/scoring.ts')
  const { briefSchema } = await load('/shared/contract.ts')

  const expectations = JSON.parse(await read('council/evals/expectations.json'))
  const all = parseCases(await read('council/evals/regression-cases.md'))
  const wanted = options.cases === 'all' ? all : options.cases.split(',').map((id) => all.find((one) => one.id === id) ?? fail(`There is no case ${id}`))
  const chosen = options.reviewers ? options.reviewers.split(',').map((id) => reviewers.find((one) => one.id === id) ?? fail(`There is no reviewer ${id}`)) : reviewers

  async function review(reviewer, mode, brief) {
    const choice = chooseModel(env, { reviewer: reviewer.id })
    const done = await timed(() => runExpert(reviewer, { mode, brief }, { choice, open: openModel(env, choice) }))
    return { reviewer: reviewer.id, model: choice.id, ...done }
  }

  async function runCase(one) {
    const { mode } = one
    const brief = briefSchema.parse({ email: one.email, preferences: one.preferences })
    const settled = await Promise.allSettled(chosen.map((reviewer) => review(reviewer, mode, brief)))
    const reviews = settled.filter(({ status }) => status === 'fulfilled').map(({ value }) => value)
    const failed = chosen.filter((_, index) => settled[index].status === 'rejected').map(({ id }) => id)
    const errors = settled.filter(({ status }) => status === 'rejected').map(({ reason }) => `a reviewer failed: ${reason?.message ?? reason}`)
    let council = null
    if (!options['no-council'] && reviews.length > 0) {
      const choice = chooseModel(env, 'council')
      try {
        council = await timed(() => runCouncil({ mode, brief, reviews, failed }, { choice, open: openModel(env, choice) }))
      } catch (error) {
        errors.push(`the Council failed: ${error.message}`)
      }
    }
    const score = combineScores(reviews.map(({ result }) => result.score))
    const usage = addUsage([...reviews, ...(council ? [council] : [])].map((part) => part.usage))
    const problems = [...errors, ...judge(expectations[one.id], { mode, score, council: council?.result, reviews })]
    const seconds = Math.max(0, ...reviews.map((part) => part.seconds)) + (council?.seconds ?? 0)
    return { ...one, score, problems, seconds, usage, reviews, council }
  }

  const queue = [...wanted]
  const results = []
  async function work() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const result = await runCase(next)
      results.push(result)
      const cost = result.usage.costMicroUsd === null ? 'no price set' : `$${(result.usage.costMicroUsd / 1e6).toFixed(3)}`
      const scores = result.reviews.map((part) => `${part.reviewer} ${part.result.score ?? '–'}`).join(', ')
      console.log(`${result.problems.length ? '✗' : '✓'} ${result.id} ${result.mode.padEnd(7)} score ${result.score ?? '–'}  ${result.seconds.toFixed(0)}s  ${cost}  (${scores})`)
      for (const problem of result.problems) console.log(`    ${problem}`)
    }
  }
  await Promise.all(Array.from({ length: Number(options['at-once']) }, work))

  const file = new URL(`council/evals/results/${new Date().toISOString().replaceAll(':', '-').slice(0, 19)}.json`, root)
  await mkdir(new URL('.', file), { recursive: true })
  await writeFile(file, JSON.stringify(results, null, 2))
  console.log(`\n${results.filter(({ problems }) => problems.length === 0).length} of ${results.length} as expected. Everything they wrote: ${file.pathname}`)
} finally {
  await vite.close()
}
