import { Hono, type Context } from 'hono'
import type { AppEnv } from '../server'
import { getMe, updateMe } from '../bl/content'
import { createContentDependencies } from '../infrastructure/content-dependencies'
import { isTalkAllowed } from '../lib/talk-access'

const me = new Hono<AppEnv>()

function context(c: Context<AppEnv>) {
  return {
    caller: { userId: c.get('userId'), credentialKind: 'clerk' as const },
    deps: createContentDependencies(c.env, c.executionCtx),
  }
}

function view(c: Context<AppEnv>, profile: Awaited<ReturnType<typeof getMe>>) {
  // Clerk identity claims refresh independently of the stored account profile.
  return {
    ...profile,
    email: c.get('userEmail'),
    name: c.get('userName'),
    // Talk (live voice with the writing partner) is a prototype behind an allowlist.
    talk: isTalkAllowed(c.env, { userId: c.get('userId'), email: c.get('userEmail') }),
  }
}

me.get('/me', async (c) => {
  const { caller, deps } = context(c)
  return c.json(view(c, await getMe(caller, deps)))
})

/** Change account settings; today only the default voice (`defaultStyleId`). */
me.patch('/me', async (c) => {
  const body: unknown = await c.req.json()
  const { caller, deps } = context(c)
  return c.json(view(c, await updateMe(caller, body, deps)))
})

export default me
