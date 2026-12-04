/**
 * Every v2 link is built from this one base path. On switch day it becomes ''
 * and the new dashboard takes over the classic URLs without editing a link.
 */
export const V2_BASE = '/v2'

/** `v2Path('/stories')` → `/v2/stories`; `v2Path()` → `/v2`. */
export function v2Path(path = '/'): string {
  const suffix = path === '/' || path === '' ? '' : path.startsWith('/') ? path : `/${path}`
  return `${V2_BASE}${suffix}` || '/'
}

/**
 * Where a story, an idea or a blog opens until its v2 screen exists. Each
 * later phase points one of these at its new v2 page; nothing else changes.
 */
export const destinations = {
  // Phase 3 (writing room) moves this to v2Path(`/stories/${id}`).
  story: (sessionId: string) => `/writing/${sessionId}`,
  // Phase 3 (stories list) replaces the classic idea page.
  idea: (ideaId: string) => `/ideas/${ideaId}`,
  // Phase 5 (blogs) moves this to v2Path(`/blogs/${id}`).
  blog: (publicationId: string) => `/publications/${publicationId}`,
  // Phase 5 (start-a-blog flow).
  newBlog: () => '/publications',
} as const
