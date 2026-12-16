import { tool } from 'ai'
import { z } from 'zod'
import { marked } from 'marked'
import { getCmsClient, getTierDisplayName, getTierLimits, isUnlimited, logger } from '@hotmetal/shared'
import type { Citation } from '@hotmetal/content-core'
import type { WriterAgent } from '../agent/writer-agent'
import { getWeekStartTimestamp } from '../lib/quota'

export const LIVE_STORY_ERROR =
  'This story is already published, so publishing it again would create a second post. ' +
  'To put a newer version on the live post, use the "Update post" button at the top of the writing room.'

export function createPublishTools(agent: WriterAgent) {
  const publish_to_cms = tool({
    description:
      'Publish the accepted draft to the CMS as a blog post. Only use this when the user explicitly confirms they want to publish. This creates a new post in the CMS with the final draft content. It cannot update a story that is already published: the writer updates a live post with the "Update post" button in the writing room.',
    inputSchema: z.object({
      slug: z.string().describe('URL-friendly slug for the post (e.g., "my-first-post")'),
      author: z.string().optional().describe("Author name. Leave it out to use the blog's default author."),
      tags: z.string().optional().describe('Comma-separated tags'),
      excerpt: z.string().optional().describe('Short excerpt for SEO and previews'),
    }),
    execute: async ({ slug, author, tags, excerpt }) => {
      const draft = agent.getCurrentDraft()
      if (!draft) {
        return { success: false, error: 'No draft exists to publish.' }
      }

      // A story with a post is live, whatever its phase: saving a revision
      // moves a published story back to "revising". Publishing it again would
      // put a second copy on the blog, so the writer updates the live post
      // from the room instead, which also keeps its address, author and tags.
      if (agent.state.cmsPostId || agent.state.writingPhase === 'published') {
        return { success: false, error: LIVE_STORY_ERROR }
      }
      // Another publish (the room's, or a second call in this step) is still
      // running and has no post id yet.
      if (agent.state.writingPhase === 'publishing') {
        return { success: false, error: 'This story is being published right now.' }
      }

      // Claim the story before the first await, as the room's publish does,
      // so a publish started meanwhile is turned away instead of posting twice.
      const phaseBefore = agent.state.writingPhase
      agent.setWritingPhase('publishing')

      try {
        // Convert markdown to HTML — the CMS stores content as HTML
        const htmlContent = await marked.parse(draft.content)

        let parsedCitations: Citation[] | undefined
        try {
          parsedCitations = draft.citations ? JSON.parse(draft.citations) as Citation[] : undefined
        } catch {
          parsedCitations = undefined
        }

        const firstContentLine = draft.content.split('\n').find((line) => line.trim().length > 0)
        const hook = firstContentLine
          ?.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
          .replace(/^#+\s*/, '')
          .replace(/\*\*/g, '')
          .replace(/\*/g, '')
          .replace(/`/g, '')
          .trim() || undefined

        const env = agent.getEnv()

        // Resolve the publication first — it selects which CMS the post lands in
        // (legacy SonicJS vs the publication's own EmDash instance).
        const pub = agent.state.publicationId
          ? await env.DAL.getPublicationById(agent.state.publicationId)
          : null
        const cmsApi = await getCmsClient(pub, env.DAL, env)
        const user = await env.DAL.getUserById(agent.state.userId)

        // The weekly limit counts every first publish, as the room's Publish
        // and the API do; publishing from the chat must not get around it.
        if (pub && user) {
          const limit = getTierLimits(user.tier).postsPerWeekPerPublication
          if (!isUnlimited(limit)) {
            const current = await env.DAL.countCompletedSessionsForWeek(pub.id, getWeekStartTimestamp())
            if (current >= limit) {
              agent.setWritingPhase(phaseBefore)
              return {
                success: false,
                error: `${getTierDisplayName(user.tier)} plan allows up to ${limit} posts per week on each blog, and this blog has reached it. It can publish again next week (weeks start Monday, UTC).`,
              }
            }
          }
        }

        // Resolve CMS publication ID from the writer-agent publication
        let cmsPublicationId: string | undefined
        if (pub) {
          if (pub.cmsPublicationId) {
            cmsPublicationId = pub.cmsPublicationId
          } else {
            try {
              const cmsPub = await cmsApi.createPublication({ title: pub.name, slug: pub.slug })
              cmsPublicationId = cmsPub.id
              await env.DAL.updatePublication(pub.id, { cmsPublicationId: cmsPub.id })
            } catch (err) {
              logger('web').error('Failed to create CMS publication during tool publish', { component: 'tools', error: err instanceof Error ? err.message : String(err) })
            }
          }
        }

        const post = await cmsApi.createPost({
          title: draft.title || 'Untitled',
          slug,
          content: htmlContent,
          // Keep the original markdown alongside the derived HTML: EmDash converts
          // markdown→Portable Text on write, and edit sessions read it back lossless.
          markdown: draft.content,
          status: 'published',
          author: author?.trim() || pub?.defaultAuthor || user?.name || undefined,
          tags,
          excerpt,
          hook,
          citations: parsedCitations,
          publishedAt: new Date().toISOString(),
          publicationId: cmsPublicationId,
        })

        agent.finalizeDraft(post.id)

        // Record the publish in D1 too, as the dashboard publish does:
        // lists, weekly quota and "can this story move?" read the session row.
        // The post is already live, so a failed write is logged, not returned.
        try {
          await env.DAL.updateSession(agent.state.sessionId, {
            status: 'completed',
            cmsPostId: post.id,
          })
        } catch (err) {
          logger('web').error(
            'Published from chat but could not record it on the session',
            {
              component: 'tools',
              sessionId: agent.state.sessionId,
              error: err instanceof Error ? err.message : String(err),
            },
          )
        }

        return {
          success: true,
          postId: post.id,
          slug: post.slug,
          title: post.title,
        }
      } catch (err) {
        agent.setWritingPhase(phaseBefore)
        const message = err instanceof Error ? err.message : 'Unknown CMS error'
        return { success: false, error: `Failed to publish: ${message}` }
      }
    },
  })

  return { publish_to_cms }
}
