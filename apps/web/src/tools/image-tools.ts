import { tool } from 'ai'
import { z } from 'zod'
import { logger } from '@hotmetal/shared'
import type { WriterAgent } from '../agent/writer-agent'
import { INLINE_ASPECTS, NANO_BANANA_MODEL } from '../lib/fal-images'
import { makeStoryImages } from '../lib/story-images'
import { cleanAlt } from '../lib/writing'

/**
 * The writing partner's image tool: one Nano Banana image for inside the
 * article, kept in R2 like the writer's own. The agent places it with its
 * next save_draft. Only given when the story's blog allows it
 * (`writerImagesEnabled`); see `IMAGE_GUIDELINES` in the system prompt.
 *
 * A tool set lives for one chat turn or one Autopilot run, so `made` caps the
 * image attempts in that turn or run (a refused or failed one counts too); the
 * daily quota alone would let one confused run spend the writer's whole day.
 */
export const MAX_IMAGES_PER_TURN = { agent: 4, scout: 3 } as const

export function createImageTools(agent: WriterAgent, trigger: 'agent' | 'scout') {
  let made = 0
  const generate_image = tool({
    description:
      'Make one image to put inside the article: a diagram, chart, labelled illustration or picture. The model draws text and labels accurately, so spell out every label, number and arrow. Takes up to a minute or two. Returns the image as Markdown; it is NOT in the draft until you put that Markdown, on its own line, where it belongs in your next save_draft.',
    inputSchema: z.object({
      prompt: z
        .string()
        .min(20)
        .max(1500)
        .describe(
          'A complete description of the image: what it shows, its layout, every label and number to write (only facts from the post), and a clean visual style with a restrained palette.',
        ),
      alt: z.string().min(3).max(200).describe('Alt text: one plain sentence saying what the image shows or explains.'),
      aspect: z
        .enum(INLINE_ASPECTS)
        .describe('Shape: 16:9 for most diagrams and wide scenes, 4:3 for charts, 1:1 or 4:5 for compact or vertical ones.'),
    }),
    execute: async ({ prompt, alt, aspect }, { abortSignal }) => {
      // Counted before the call, so images asked for side by side count too.
      if (made >= MAX_IMAGES_PER_TURN[trigger]) {
        return { success: false, error: 'That’s enough images for this post. Don’t make more; carry on with the text.' }
      }
      made++
      try {
        const env = agent.getEnv()
        const result = await makeStoryImages({
          env,
          sessionId: agent.name,
          userId: agent.state.userId,
          userTier: await agent.getUserTier(),
          publicationId: agent.state.publicationId ?? null,
          prompt,
          count: 1,
          spec: { model: NANO_BANANA_MODEL, aspect },
          inline: true,
          trigger,
          // Without an image domain (local dev) the URL is a path on this app.
          origin: '',
          signal: abortSignal,
        })
        if (!result.ok) {
          return {
            success: false,
            error:
              result.status === 429
                ? 'The writer has used today’s images. Carry on without images.'
                : result.status === 422
                  ? 'The image model would not draw that. Describe it differently, or carry on without it.'
                  : 'Couldn’t make the image right now. Carry on without it.',
          }
        }
        const text = cleanAlt(alt) || 'An image for this post'
        const markdown = `![${text}](${result.images[0].url})`
        return {
          success: true,
          markdown,
          note: 'Not in the draft yet. Put this exact Markdown on its own line where it belongs in your next save_draft.',
        }
      } catch (error) {
        logger('web').error('generate_image failed', { component: 'tools', error: error instanceof Error ? error.message : String(error) })
        return { success: false, error: 'Couldn’t make the image right now. Carry on without it.' }
      }
    },
  })

  return { generate_image }
}
