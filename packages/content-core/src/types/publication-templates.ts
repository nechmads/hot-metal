/**
 * The publication templates a user can choose from.
 *
 * Kept here — beside the other publication models — because the same list is
 * needed by the settings UI, the internal API, the agents API and its OpenAPI
 * spec. It previously lived as a string literal in each of those, which is how
 * a template can end up selectable but unvalidated, or validated but unlisted.
 *
 * `id` is what is stored in `publications.template_id` and what the blog
 * frontends switch on, so these strings are a persisted contract: add freely,
 * but never rename or remove one without migrating the rows that reference it.
 */
export interface PublicationTemplate {
  id: string
  name: string
  /** One line, shown under the picker in publication settings. */
  description: string
  /**
   * The size story images are generated at for this template: the shape its
   * post page shows the featured image in, so the image isn't cropped there.
   * Every size stays within fal's Seedream limits (921,600 to 4,624,220
   * pixels) and its cheaper price tier (up to 1536², 2,359,296 pixels).
   */
  imageSize: ImageSize
}

export interface ImageSize {
  width: number
  height: number
}

/** For a story with no blog yet, or an unknown template: a square crops evenly to any shape. */
export const DEFAULT_IMAGE_SIZE: ImageSize = { width: 1280, height: 1280 }

export const PUBLICATION_TEMPLATES = [
  {
    id: 'starter',
    name: 'Starter',
    description: 'Clean, minimal, content-focused design.',
    // 2:1: the post page's wide band (about 2.4:1) and 16:10 cards; close to a 1.91:1 share card.
    imageSize: { width: 2048, height: 1024 },
  },
  {
    id: 'editorial',
    name: 'Editorial',
    description: 'Magazine-style with serif typography and drop caps.',
    // 3:2: the cards; the post page shows the image whole.
    imageSize: { width: 1728, height: 1152 },
  },
  {
    id: 'bold',
    name: 'Bold',
    description: 'Tech-forward with geometric layout and thick borders.',
    // 16:10: the explore grid and the post page's side panel.
    imageSize: { width: 1792, height: 1120 },
  },
  {
    id: 'press-machine',
    name: 'Press Machine',
    description:
      'A newspaper front page: ruled columns, a commanding lead headline, and a typographic date plate where a post has no image.',
    // Square: every slot is 1:1.
    imageSize: { width: 1280, height: 1280 },
  },
  {
    id: 'one-signal',
    name: 'One Signal',
    description:
      'A dark dispatch log: a numbered index instead of cards, with a long-form reading column.',
    // 16:5: the one image treatment this design allows, a wide strip.
    imageSize: { width: 2560, height: 800 },
  },
  {
    id: 'cover-stock',
    name: 'Cover Stock',
    description:
      'Every post gets a typographic cover: a face-out bookshelf home page, and an article that opens on its own cover.',
    // 2:1: the illustration zone of the cover.
    imageSize: { width: 2048, height: 1024 },
  },
  {
    id: 'horizon',
    name: 'Horizon',
    description:
      'Time is the spine: a large date axis across the top, posts hung from their real dates, and only "now" in colour.',
    // Square: a single annotation beside the opening.
    imageSize: { width: 1280, height: 1280 },
  },
  {
    id: 'poster',
    name: 'Poster',
    description:
      'The headline is the argument: the lead title fills the first screen, the archive is a wall of type, images appear only on hover.',
    // Square: a small square beside the headline.
    imageSize: { width: 1280, height: 1280 },
  },
] as const satisfies readonly PublicationTemplate[]

/** The id of a template that actually exists, narrowed from the list above. */
export type PublicationTemplateId = (typeof PUBLICATION_TEMPLATES)[number]['id']

export const PUBLICATION_TEMPLATE_IDS: readonly PublicationTemplateId[] =
  PUBLICATION_TEMPLATES.map((t) => t.id)

export const DEFAULT_PUBLICATION_TEMPLATE_ID: PublicationTemplateId = 'starter'

/** The size to generate a story image at for a blog using this template. */
export function templateImageSize(templateId: string | null | undefined): ImageSize {
  return PUBLICATION_TEMPLATES.find((t) => t.id === templateId)?.imageSize ?? DEFAULT_IMAGE_SIZE
}

/** Narrows on success, so a checked id can be assigned to `PublicationTemplateId`. */
export function isValidTemplateId(templateId: string): templateId is PublicationTemplateId {
  return (PUBLICATION_TEMPLATE_IDS as readonly string[]).includes(templateId)
}
