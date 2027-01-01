import { Hono } from 'hono'
import type { AppEnv } from '../../server'
import {
  getColdEmailReview,
  reviewColdEmail,
  type ReviewColdEmailCommand,
} from '../../bl/cold-emails'
import { readTopicBody } from '../../http/topics'
import { createColdEmailDependencies } from '../../infrastructure/cold-email-dependencies'

const router = new Hono<AppEnv>()

router.post('/cold-email-reviews', async (c) => {
  // The Council checks every field, and says which one is wrong.
  const body = await readTopicBody<ReviewColdEmailCommand>(c)
  const started = await reviewColdEmail(
    { userId: c.get('userId'), credentialKind: 'api-key' },
    body,
    createColdEmailDependencies(c.env),
  )
  return c.json({ data: started }, 202)
})

router.get('/cold-email-reviews/:id', async (c) =>
  c.json({
    data: await getColdEmailReview(
      { userId: c.get('userId'), credentialKind: 'api-key' },
      c.req.param('id'),
      createColdEmailDependencies(c.env),
    ),
  }),
)

export default router
