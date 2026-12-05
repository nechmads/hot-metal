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
 * Where each thing opens. A destination that still points at a classic page
 * moves to its v2 page in a later phase; nothing else changes.
 */
export const destinations = {
  story: (sessionId: string) => v2Path(`/stories/${sessionId}`),
  stories: (show?: string) => v2Path(show ? `/stories?show=${show}` : '/stories'),
  // Changing a post that is already live stays in the classic editor for now.
  updateLivePost: (sessionId: string) => `/writing/${sessionId}`,
  // Phase 5 (blogs) moves this to v2Path(`/blogs/${id}`).
  blog: (publicationId: string) => `/publications/${publicationId}`,
  // Phase 5 (start-a-blog flow).
  newBlog: () => '/publications',
  // Phase 6 (settings): LinkedIn and X connections.
  connections: () => '/settings',
} as const
