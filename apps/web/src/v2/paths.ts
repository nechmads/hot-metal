/**
 * Where the dashboard is mounted; every link in it is built from this. The
 * public site keeps the root (`/`, `/blog`, `/pricing`, ...).
 */
export const V2_BASE = '/dashboard'

/** `v2Path('/stories')` → `/dashboard/stories`; `v2Path()` → `/dashboard`. */
export function v2Path(path = '/'): string {
  const suffix = path === '/' || path === '' ? '' : path.startsWith('/') ? path : `/${path}`
  return `${V2_BASE}${suffix}` || '/'
}

/** What the start-a-blog flow starts from. */
export interface NewBlogOptions {
  /** The story the writer came from: the flow ends with a way back to it. */
  story?: string
  /** Move that story into the new blog. */
  move?: boolean
  /** The look to start on. */
  look?: string
}

/** Where each thing opens. */
export const destinations = {
  story: (sessionId: string) => v2Path(`/stories/${sessionId}`),
  stories: (show?: string) => v2Path(show ? `/stories?show=${show}` : '/stories'),
  /** Stories' Ideas, with this idea opened. */
  idea: (ideaId: string) => v2Path(`/stories?show=idea&idea=${encodeURIComponent(ideaId)}`),
  blogs: () => v2Path('/blogs'),
  blog: (publicationId: string) => v2Path(`/blogs/${publicationId}`),
  newBlog: (options: NewBlogOptions = {}) => {
    const q = new URLSearchParams()
    if (options.story) q.set('story', options.story)
    if (options.move) q.set('move', '1')
    if (options.look) q.set('look', options.look)
    const query = q.toString()
    return v2Path(`/blogs/new${query ? `?${query}` : ''}`)
  },
  voice: () => v2Path('/voice'),
  autopilot: (publicationId: string) => v2Path(`/blogs/${publicationId}/autopilot`),
  blogSettings: (publicationId: string) => v2Path(`/blogs/${publicationId}/settings`),
  comments: (publicationId: string) => v2Path(`/blogs/${publicationId}/comments`),
  settings: (section?: 'sharing' | 'emails' | 'assistants' | 'api-keys') => v2Path(section ? `/settings#${section}` : '/settings'),
  /** Where LinkedIn and X get connected. */
  connections: () => v2Path('/settings#sharing'),
} as const
