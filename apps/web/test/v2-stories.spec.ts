import { describe, expect, it } from 'vitest'
import type { Idea, Session } from '../src/lib/types'
import {
  buildStories,
  countByStage,
  groupStories,
  parseFilter,
  sessionStage,
  topicTitle,
} from '../src/v2/lib/stories'

function session(id: string, over: Partial<Session> = {}): Session {
  return {
    id,
    userId: 'u',
    title: id,
    status: 'active',
    currentDraftVersion: 0,
    cmsPostId: null,
    publicationId: 'a',
    ideaId: null,
    seedContext: null,
    featuredImageUrl: null,
    styleId: null,
    readyAt: null,
    chatToken: null,
    createdAt: 0,
    updatedAt: 100,
    ...over,
  }
}

function idea(id: string, over: Partial<Idea> = {}): Idea {
  return {
    id,
    publicationId: 'a',
    topicId: null,
    title: id,
    angle: '',
    summary: '',
    sources: null,
    status: 'new',
    sessionId: null,
    relevanceScore: null,
    createdAt: 50,
    updatedAt: 50,
    ...over,
  }
}

describe('sessionStage', () => {
  it('is published once there is a post or the story is completed', () => {
    expect(sessionStage(session('s', { cmsPostId: 'p' }))).toBe('published')
    expect(sessionStage(session('s', { status: 'completed' }))).toBe('published')
    // A published story never shows as ready, even if ready_at lingered.
    expect(sessionStage(session('s', { cmsPostId: 'p', readyAt: 5 }))).toBe('published')
  })
  it('is ready while an Autopilot draft waits for review, otherwise drafting', () => {
    expect(sessionStage(session('s', { readyAt: 5 }))).toBe('ready')
    expect(sessionStage(session('s'))).toBe('drafting')
    expect(sessionStage(session('s', { readyAt: undefined }))).toBe('drafting')
  })
})

describe('buildStories', () => {
  const sessions = [
    session('old', { updatedAt: 10 }),
    session('ready', { readyAt: 300, updatedAt: 20 }),
    session('other-blog', { publicationId: 'b', updatedAt: 200 }),
    session('loose', { publicationId: null, updatedAt: 150 }),
    session('gone', { status: 'archived', updatedAt: 999 }),
  ]
  const ideas = [idea('idea'), idea('dismissed', { status: 'dismissed' }), idea('b-idea', { publicationId: 'b' })]

  it('merges sessions and new ideas, newest first, without archived or dismissed ones', () => {
    expect(buildStories(sessions, ideas, 'all').map((s) => s.id)).toEqual([
      'ready',
      'other-blog',
      'loose',
      'idea',
      'b-idea',
      'old',
    ])
  })
  it('keeps only one blog’s stories in a blog scope', () => {
    expect(buildStories(sessions, ideas, 'a').map((s) => s.id)).toEqual(['ready', 'idea', 'old'])
  })
  it('counts and groups by stage, ready first and empty groups left out', () => {
    const items = buildStories(sessions, ideas, 'all')
    expect(countByStage(items)).toEqual({ idea: 2, drafting: 3, ready: 1, published: 0 })
    expect(groupStories(items).map((g) => [g.stage, g.items.length])).toEqual([
      ['ready', 1],
      ['drafting', 3],
      ['idea', 2],
    ])
  })
})

describe('parseFilter', () => {
  it('accepts the four stages and falls back to all', () => {
    expect(parseFilter('ready')).toBe('ready')
    expect(parseFilter('idea')).toBe('idea')
    expect(parseFilter('nope')).toBe('all')
    expect(parseFilter(null)).toBe('all')
  })
})

describe('topicTitle', () => {
  it('uses the first line of the topic', () => {
    expect(topicTitle('  Why tool fatigue keeps getting worse \nmore notes')).toBe('Why tool fatigue keeps getting worse')
    expect(topicTitle('   \n ')).toBeUndefined()
  })
  it('cuts a long topic at a word', () => {
    const t = topicTitle(
      'What I learned shipping my first AI agent to production, and the three mistakes I would never make again',
    )!
    expect(t.length).toBeLessThanOrEqual(81)
    expect(t.endsWith('…')).toBe(true)
    expect(t).toBe('What I learned shipping my first AI agent to production, and the three mistakes…')
  })
})
