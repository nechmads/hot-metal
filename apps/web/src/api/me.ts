import { Hono } from 'hono'
import type { AppEnv } from '../server'
import { getMe } from '../bl/content'
import { createContentDependencies } from '../infrastructure/content-dependencies'
import { isDashboardV2Allowed } from '../lib/dashboard-v2-access'

const me = new Hono<AppEnv>()

me.get('/me', async (c) => {
  const profile = await getMe(
    { userId: c.get('userId'), credentialKind: 'clerk' },
    createContentDependencies(c.env, c.executionCtx),
  )
  // Clerk identity claims refresh independently of the stored account profile.
  return c.json({
    ...profile,
    email: c.get('userEmail'),
    name: c.get('userName'),
    // Whether this account may open the new dashboard at /v2 (allow-list only
    // until switch day). The SPA uses it for the links and the route gate.
    dashboardV2: isDashboardV2Allowed(c.env.DASHBOARD_V2_ALLOWLIST, {
      userId: c.get('userId'),
      email: c.get('userEmail'),
    }),
  })
})

export default me
