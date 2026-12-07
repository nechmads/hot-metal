import { getAgentByName } from 'agents'
import { getTierLimits } from '@hotmetal/shared'
import { Hono, type Context } from 'hono'
import type { AppEnv } from '../server'
import type { WriterAgent } from '../agent/writer-agent'
import { authorizeWritingSession } from '../bl/generation'
import { createGenerationDependencies } from '../infrastructure/generation-dependencies'
import { isTalkAllowed, TALK_MINUTES_HEADER } from '../lib/talk-access'
import { errorHandler } from '../middleware/error-handler'

/**
 * Talk: a live voice conversation with the writer, to plan the first draft or the changes to one.
 * The browser sends its WebRTC offer here; the story's writer agent creates the
 * GPT-Live session, attaches to it, and returns OpenAI's answer.
 */
const talk = new Hono<AppEnv>()
talk.onError(errorHandler)

async function storyAgent(c: Context<AppEnv>) {
  const caller = { userId: c.get('userId'), credentialKind: 'clerk' as const }
  if (!isTalkAllowed(c.env, { userId: caller.userId, email: c.get('userEmail') })) return null
  const sessionId = c.req.param('sessionId') ?? ''
  // Talking may run research tools and starts drafting: the same right as chatting.
  await authorizeWritingSession(caller, sessionId, 'write', createGenerationDependencies(c.env))
  return getAgentByName<Env, WriterAgent>(c.env.WRITER_AGENT, sessionId)
}

talk.post('/sessions/:sessionId/talk', async (c) => {
  const agent = await storyAgent(c)
  if (!agent) return c.json({ error: 'Not found' }, 404)
  const body = await c.req.text()
  // Each call costs real money at OpenAI: the writer's plan sets how many a
  // day (counted exactly by their TalkQuota object) and how long each runs.
  const limits = getTierLimits(c.get('userTier'))
  const quota = c.env.TALK_QUOTA.get(c.env.TALK_QUOTA.idFromName(c.get('userId')))
  const day = new Date().toISOString().slice(0, 10)
  const { ok } = await quota.take(day, limits.talkCallsPerDay)
  if (!ok) {
    return c.json({ error: `That’s all ${limits.talkCallsPerDay} calls for today. You can talk again tomorrow, or keep going here by typing.` }, 429)
  }
  // A call that never started (a bad offer, a busy writer, OpenAI refusing,
  // the agent restarting) doesn't count.
  const giveBack = () => quota.giveBack(day).catch(() => undefined)
  let response: Response
  try {
    response = await agent.fetch(
      new Request('https://internal/talk/start', {
        method: 'POST',
        body,
        headers: { [TALK_MINUTES_HEADER]: String(limits.talkMinutesPerCall) },
      }),
    )
  } catch (error) {
    await giveBack()
    throw error
  }
  if (!response.ok) await giveBack()
  return response
})

talk.post('/sessions/:sessionId/talk/end', async (c) => {
  const agent = await storyAgent(c)
  if (!agent) return c.json({ error: 'Not found' }, 404)
  const body = await c.req.text()
  return agent.fetch(new Request('https://internal/talk/end', { method: 'POST', body: body || '{}' }))
})

export default talk
