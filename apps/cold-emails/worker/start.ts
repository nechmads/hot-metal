/** Starting a session: what is checked before any model is paid for. */
import { LIMITS, type Brief, type startSchema } from '../shared/contract'
import type { z } from 'zod'
import { chooseModel } from './ai/models'
import { councilSkill, findReviewer } from './ai/registry'
import { randomToken, sha256 } from './crypto'
import { checkLimits, insertRun, removeRun, type LimitHit, type Visitor } from './db/limits'
import { COUNCIL, findRepeat, findSession, insertSession, removeSession, type NewReview } from './db/sessions'
import { setContactEmail, type Workspace } from './db/workspaces'
import type { Env } from './env'
import { EXPECTED_COST_MICRO_USD } from './workflow'

const REPEAT_WITHIN_MS = 10 * 60_000

export class Refusal extends Error {
  constructor(
    readonly status: 400 | 404 | 413 | 429 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

const LIMIT_MESSAGE: Record<LimitHit, string> = {
  visitor: "You've used today's sessions from this connection. Come back tomorrow: your finished reviews stay here.",
  email: "You've used today's sessions for this email address. Come back tomorrow: your finished reviews stay here.",
  everyone: 'The Council has read all it can today. Please try again tomorrow.',
}

const size = (brief: Brief): number => JSON.stringify(brief).length

export async function startSession(env: Env, workspace: Workspace, request: z.output<typeof startSchema>, visitor: Visitor): Promise<string> {
  const { mode, brief } = request
  if (mode === 'write') brief.email = { subject: '', body: '' }
  else if (brief.email.body === '') throw new Refusal(400, 'email_missing', 'Paste the email you want reviewed.')
  if (mode === 'write' && [brief.preferences.instructions, brief.sender.offer, brief.sender.description].every((text) => text === '')) {
    throw new Refusal(400, 'brief_missing', 'Say what the email is for: what you offer, and who you are writing to.')
  }
  if (size(brief) > LIMITS.brief) throw new Refusal(413, 'too_long', 'That is more than the Council can read at once. Shorten the research or the notes.')

  const ids = [...new Set(request.reviewers)]
  const chosen = ids.map(findReviewer).filter((reviewer) => reviewer !== undefined)
  if (chosen.length !== ids.length) throw new Refusal(400, 'unknown_reviewer', 'One of those reviewers does not exist.')

  const contactEmail = request.contactEmail?.toLowerCase() ?? workspace.contactEmail
  if (contactEmail === null && !workspace.owner && !workspace.account) throw new Refusal(400, 'contact_missing', 'Tell us where to send the result.')
  if (contactEmail !== null && contactEmail !== workspace.contactEmail) await setContactEmail(env.DB, workspace.id, contactEmail)

  // Only their own earlier session: a link someone shared with them is not theirs to build on.
  const parent = request.parent === undefined ? null : await findSession(env.DB, request.parent)
  const parentToken = parent?.workspace_id === workspace.id ? parent.token : null

  const requestHash = await sha256(JSON.stringify([mode, ids, request.council, brief, parentToken]))
  const repeat = await findRepeat(env.DB, workspace.id, requestHash, Date.now() - REPEAT_WITHIN_MS)
  if (repeat !== null) return repeat

  const describe = async (reviewer: string, skill: { version: string; markdown: string }, model: string): Promise<NewReview> => ({
    reviewer,
    skillVersion: skill.version,
    skillHash: await sha256(skill.markdown),
    model,
  })
  const reviews = await Promise.all([
    ...chosen.map((reviewer) => describe(reviewer.id, reviewer.skill, chooseModel(env, { reviewer: reviewer.id }).id)),
    ...(request.council ? [describe(COUNCIL, councilSkill, chooseModel(env, 'council').id)] : []),
  ])

  const [token, runId] = [randomToken(), crypto.randomUUID()]
  const requestKey = await sha256(`${workspace.id}:${requestHash}:${Math.floor(Date.now() / REPEAT_WITHIN_MS)}`)
  try {
    await insertSession(env.DB, { token, runId, workspaceId: workspace.id, parentToken, mode, brief, contactEmail, requestHash, requestKey, wantsCouncil: request.council, reviews })
  } catch (error) {
    // The same request won the race a moment ago.
    const other = await findRepeat(env.DB, workspace.id, requestHash, Date.now() - REPEAT_WITHIN_MS)
    if (other !== null) return other
    throw error
  }
  const emailHash = contactEmail === null ? null : await sha256(contactEmail)
  await insertRun(env.DB, runId, visitor, emailHash, chosen.length * EXPECTED_COST_MICRO_USD.expert + (request.council ? EXPECTED_COST_MICRO_USD.council : 0))
  try {
    const hit = workspace.owner ? null : await checkLimits(env, visitor, emailHash, workspace.account ? env.DAILY_SESSIONS_PER_ACCOUNT : env.DAILY_SESSIONS_PER_VISITOR)
    if (hit !== null) throw new Refusal(hit === 'everyone' ? 503 : 429, `limit_${hit}`, LIMIT_MESSAGE[hit])
    await env.COUNCIL.create({ id: runId, params: { token } })
  } catch (error) {
    await Promise.all([removeSession(env.DB, token), removeRun(env.DB, runId)])
    throw error
  }
  return token
}

/** Deletes a session of this workspace, and stops the reviewers if they are still at it. What it cost stays counted. */
export async function deleteSession(env: Env, workspace: Workspace, token: string): Promise<boolean> {
  const session = await findSession(env.DB, token)
  if (session?.workspace_id !== workspace.id) return false
  await removeSession(env.DB, token)
  if (session.status === 'working') {
    try {
      await (await env.COUNCIL.get(session.run_id)).terminate()
    } catch {
      // It ended on its own in the meantime. If it hasn't, it finds the session gone and stops there.
    }
  }
  return true
}
