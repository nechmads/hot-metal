import { generateText } from 'ai'
import type { LanguageModelV4 } from '@ai-sdk/provider'
import { logger } from '@hotmetal/shared'
import type { DraftInput } from './index'

const INLINE_PROMPT_SYSTEM = `You write prompts for Nano Banana, an image model that draws diagrams, charts, labelled illustrations and scenes accurately, including the text in them.

The writer is putting an image into their blog post at a marked point. Write one prompt for the image that belongs there: the one that best helps a reader understand or remember what the surrounding text says.

- If the passage explains a process, a structure, a comparison or numbers, describe a clear diagram or chart: every element, label and arrow, and the exact words to write. Use only facts and numbers that are in the post.
- If the passage makes a point a picture would land better, describe one cohesive illustration or scene for it.
- Name a clean visual style that suits the post, with a restrained palette and plenty of white space.
- No title banner, watermark or caption unless the passage needs one.

Keep it under 120 words. Respond with ONLY the prompt text, no explanation or preamble.`

const ALT_SYSTEM = `Write the alt text for an image in a blog post, from the description it was made from. One plain sentence, under 120 characters, saying what the image shows (for a diagram or chart, what it explains). No "Image of" or "Picture of". Respond with ONLY the alt text.`

/** Where the image goes: the text just before and just after that point. */
export interface InsertionContext {
  before: string
  after: string
}

/**
 * A prompt for an image at a point in the article, written from the text
 * around that point (and the post's opening, for its subject and tone).
 * Returns an empty string on failure (non-blocking).
 */
export async function createInlineImagePrompt(
  model: LanguageModelV4,
  draft: DraftInput,
  context: InsertionContext,
): Promise<string> {
  const opening = draft.content.slice(0, 1200)
  try {
    const result = await generateText({
      model,
      instructions: INLINE_PROMPT_SYSTEM,
      messages: [
        {
          role: 'user',
          content: `Title: ${draft.title || 'Untitled'}\n\nThe post opens:\n${opening}\n\nThe image goes at [IMAGE]:\n${context.before.slice(-1500)}\n[IMAGE]\n${context.after.slice(0, 800)}`,
        },
      ],
    })
    return result.text.trim()
  } catch (err) {
    logger('web').error('createInlineImagePrompt error', { component: 'writing', error: err instanceof Error ? err.message : String(err) })
    return ''
  }
}

/** Alt text for an image made from `prompt`; falls back to the start of the prompt. */
export async function createImageAlt(model: LanguageModelV4, prompt: string): Promise<string> {
  try {
    const result = await generateText({ model, instructions: ALT_SYSTEM, messages: [{ role: 'user', content: prompt }] })
    const alt = cleanAlt(result.text)
    if (alt) return alt
  } catch (err) {
    logger('web').warn('createImageAlt error', { component: 'writing', error: err instanceof Error ? err.message : String(err) })
  }
  return cleanAlt(prompt.split(/(?<=[.!?])\s/)[0])
}

/**
 * One line, short, without the characters that would end Markdown's
 * `![alt](url)` early.
 */
export function cleanAlt(text: string): string {
  const flat = text.replace(/[[\]\\]/g, '').replace(/\s+/g, ' ').trim().replace(/^["']|["']$/g, '')
  return flat.length > 125 ? `${flat.slice(0, 124).trimEnd()}…` : flat
}
