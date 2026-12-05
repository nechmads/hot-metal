import type { Idea, Session } from '@/lib/types'

/**
 * A story's place on the way from idea to post. Ideas are new Autopilot
 * ideas; the other three are writing sessions.
 */
export type Stage = 'idea' | 'drafting' | 'ready' | 'published'

export const STAGES: readonly Stage[] = ['idea', 'drafting', 'ready', 'published']

/** The order of the groups in the Stories list: what needs the writer first. */
export const LIST_ORDER: readonly Stage[] = ['ready', 'drafting', 'idea', 'published']

export const STAGE_NAME: Record<Stage, string> = {
  idea: 'Ideas',
  drafting: 'Drafting',
  ready: 'Ready',
  published: 'Published',
}

/** The stepper's labels in the writing room (singular). */
export const STEP_NAME: Record<Stage, string> = {
  idea: 'Idea',
  drafting: 'Drafting',
  ready: 'Ready',
  published: 'Published',
}

/**
 * Published once it has a post (or was completed); ready while an Autopilot
 * draft waits for review (`readyAt`); otherwise drafting. Archived sessions
 * never reach the list (`fetchSessions` drops them).
 */
export function sessionStage(s: Pick<Session, 'status' | 'cmsPostId' | 'readyAt'>): Exclude<Stage, 'idea'> {
  if (s.status === 'completed' || s.cmsPostId) return 'published'
  if (s.readyAt != null) return 'ready'
  return 'drafting'
}

export type StoryItem =
  | { kind: 'session'; id: string; stage: Exclude<Stage, 'idea'>; title: string | null; publicationId: string | null; at: number; session: Session }
  | { kind: 'idea'; id: string; stage: 'idea'; title: string; publicationId: string; at: number; idea: Idea }

/**
 * Sessions and new ideas as one list for a scope ('all' or a blog id),
 * newest first. Sessions sort by their last change, ideas by when they were
 * found.
 */
export function buildStories(sessions: Session[], ideas: Idea[], scope: string): StoryItem[] {
  const inScope = (publicationId: string | null) => scope === 'all' || publicationId === scope
  const items: StoryItem[] = [
    ...sessions
      .filter((s) => s.status !== 'archived' && inScope(s.publicationId))
      .map((s): StoryItem => ({
        kind: 'session',
        id: s.id,
        stage: sessionStage(s),
        title: s.title,
        publicationId: s.publicationId,
        at: s.readyAt ?? s.updatedAt,
        session: s,
      })),
    ...ideas
      .filter((i) => i.status === 'new' && inScope(i.publicationId))
      .map((i): StoryItem => ({
        kind: 'idea',
        id: i.id,
        stage: 'idea',
        title: i.title,
        publicationId: i.publicationId,
        at: i.createdAt,
        idea: i,
      })),
  ]
  return items.sort((a, b) => b.at - a.at)
}

export function countByStage(items: StoryItem[]): Record<Stage, number> {
  const counts: Record<Stage, number> = { idea: 0, drafting: 0, ready: 0, published: 0 }
  for (const item of items) counts[item.stage]++
  return counts
}

/** The list grouped in LIST_ORDER, leaving out empty groups. */
export function groupStories(items: StoryItem[]): { stage: Stage; items: StoryItem[] }[] {
  return LIST_ORDER.map((stage) => ({ stage, items: items.filter((i) => i.stage === stage) })).filter(
    (g) => g.items.length > 0,
  )
}

/** A filter from the URL (`?show=ready`), or 'all' for anything else. */
export function parseFilter(value: string | null): Stage | 'all' {
  return (STAGES as readonly string[]).includes(value ?? '') ? (value as Stage) : 'all'
}

const TITLE_MAX = 80

/**
 * A working title for a story started from the composer, until the first
 * draft names it: the topic's first line, cut at a word near 80 characters.
 * Returns undefined for a topic with no words.
 */
export function topicTitle(topic: string): string | undefined {
  const line = topic.trim().split('\n')[0].replace(/\s+/g, ' ').trim()
  if (!line) return undefined
  if (line.length <= TITLE_MAX) return line
  const cut = line.slice(0, TITLE_MAX)
  const space = cut.lastIndexOf(' ')
  return `${(space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`
}
