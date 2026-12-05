import type { PublicationConfig, Session } from '@/lib/types'
import type { StoriesData } from '../../data/useStoriesData'
import { PLACEHOLDER_TAGLINE, type MockContent } from '../../looks/BlogMock'
import { sessionStage } from '../../lib/stories'

const titled = (s: Session) => !!s.title?.trim()
const newestFirst = (a: Session, b: Session) => b.updatedAt - a.updatedAt

/** The writer's own story titles, newest first: what a blog they start would hold. */
export function storyTitles(sessions: readonly Session[] | undefined): string[] {
  return (sessions ?? [])
    .filter(titled)
    .sort(newestFirst)
    .slice(0, 3)
    .map((s) => s.title!.trim())
}

/**
 * What a blog's preview shows: its name and line, and its newest posts.
 * `posts` are the blog's real post titles when they've been fetched; until
 * then the stories published from Hot Metal stand in.
 */
export function blogContent(
  pub: Pick<PublicationConfig, 'id' | 'name' | 'tagline' | 'description'>,
  sessions: readonly Session[] | undefined,
  posts?: readonly string[],
): MockContent {
  const published = (sessions ?? [])
    .filter((s) => s.publicationId === pub.id && sessionStage(s) === 'published' && titled(s))
    .sort(newestFirst)
    .map((s) => s.title!.trim())
  return {
    name: pub.name,
    tagline: pub.tagline?.trim() || pub.description?.trim() || PLACEHOLDER_TAGLINE,
    titles: (posts?.length ? posts : published).slice(0, 3),
  }
}

/** A blog whose site is still being set up, or whose setup failed. */
export function setupState(pub: Pick<PublicationConfig, 'cmsProvider' | 'cmsProvisioningStatus'>) {
  if (pub.cmsProvider !== 'emdash') return null
  if (pub.cmsProvisioningStatus === 'provisioning') return 'provisioning'
  if (pub.cmsProvisioningStatus === 'failed') return 'failed'
  return null
}

/** One line on what a blog has going on: stories ready, drafting, ideas waiting. */
export function blogStatus(pub: PublicationConfig, data: StoriesData | null) {
  const setup = setupState(pub)
  if (setup === 'provisioning') return { text: 'Setting up…', hot: false }
  if (setup === 'failed') return { text: 'Setup didn’t finish', hot: true }
  const stages = (data?.sessions ?? []).filter((s) => s.publicationId === pub.id).map(sessionStage)
  const ready = stages.filter((s) => s === 'ready').length
  const drafting = stages.filter((s) => s === 'drafting').length
  const ideas = (data?.ideas ?? []).filter((i) => i.publicationId === pub.id).length
  const text = [
    ready ? `${ready} ready` : '',
    drafting ? `${drafting} drafting` : '',
    ideas ? `${ideas} idea${ideas === 1 ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return { text: text || (pub.scoutEnabled ? 'Autopilot on' : 'All caught up'), hot: ready > 0 }
}
