import { beforeEach, describe, expect, it, vi } from 'vitest'

const cms = {
  createPost: vi.fn(),
  updatePost: vi.fn(),
  createPublication: vi.fn(),
}
vi.mock('@hotmetal/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@hotmetal/shared')>()),
  getCmsClient: vi.fn(async () => cms),
  logger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }),
}))

import { createPublishTools, LIVE_STORY_ERROR } from '../src/tools/cms-publish'
import type { WriterAgent } from '../src/agent/writer-agent'
import type { WritingPhase } from '../src/agent/state'
import { buildSystemPrompt } from '../src/prompts/system-prompt'

type Draft = { version: number; title: string; content: string; citations: string | null }

/**
 * The parts of WriterAgent the tool touches. Its phase moves the way the real
 * agent's does: publishing (finalizeDraft) marks the story "published" with
 * its post id, and saving a new version (saveDraft) moves it back to
 * "revising" while the post id stays.
 */
function fakeAgent(options: { publishedThisWeek?: number; defaultAuthor?: string } = {}) {
  const drafts: Draft[] = []
  const updateSession = vi.fn(async () => undefined)
  const agent = {
    state: {
      userId: 'user-1',
      sessionId: 'session-1',
      publicationId: 'pub-1',
      writingPhase: 'idle' as WritingPhase,
      cmsPostId: null as string | null,
    },
    getCurrentDraft: () => drafts[drafts.length - 1] ?? null,
    getEnv: () => ({
      DAL: {
        getPublicationById: vi.fn(async () => ({
          id: 'pub-1',
          name: 'Blog',
          slug: 'blog',
          cmsPublicationId: 'cms-pub-1',
          defaultAuthor: options.defaultAuthor ?? 'Blog Author',
        })),
        getUserById: vi.fn(async () => ({ id: 'user-1', name: 'Account Name', tier: 'creator' })),
        countCompletedSessionsForWeek: vi.fn(async () => options.publishedThisWeek ?? 0),
        updatePublication: vi.fn(),
        updateSession,
      },
    }),
    saveDraft(title: string, content: string) {
      drafts.push({ version: drafts.length + 1, title, content, citations: null })
      agent.state = { ...agent.state, writingPhase: 'revising' }
    },
    finalizeDraft(cmsPostId: string) {
      agent.state = { ...agent.state, writingPhase: 'published', cmsPostId }
    },
    setWritingPhase(writingPhase: WritingPhase) {
      agent.state = { ...agent.state, writingPhase }
    },
  }
  return { agent, updateSession }
}

function publish(
  agent: ReturnType<typeof fakeAgent>['agent'],
  input: Record<string, unknown> = { slug: 'my-story', author: 'Writer' },
) {
  const { publish_to_cms } = createPublishTools(agent as unknown as WriterAgent)
  const execute = publish_to_cms.execute as unknown as (
    input: unknown,
    options: { toolCallId: string; messages: [] },
  ) => Promise<{ success: true; postId: string } | { success: false; error: string }>
  return execute(input, { toolCallId: 'call-1', messages: [] })
}

describe('publish_to_cms', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cms.createPost.mockImplementation(async (input: { slug: string; title: string }) => ({
      id: 'post-1',
      slug: input.slug,
      title: input.title,
    }))
  })

  it('publishes a story that has never been published and records it on the session', async () => {
    const { agent, updateSession } = fakeAgent()
    agent.saveDraft('My story', 'The first version.')

    await expect(publish(agent)).resolves.toMatchObject({ success: true, postId: 'post-1' })

    expect(cms.createPost).toHaveBeenCalledTimes(1)
    expect(agent.state).toMatchObject({ writingPhase: 'published', cmsPostId: 'post-1' })
    expect(updateSession).toHaveBeenCalledWith('session-1', { status: 'completed', cmsPostId: 'post-1' })
  })

  it('refuses to publish a published story again after it was revised', async () => {
    const { agent } = fakeAgent()
    agent.saveDraft('My story', 'The first version.')
    await publish(agent)
    agent.saveDraft('My story', 'A better second version.')
    expect(agent.state.writingPhase).toBe('revising')

    await expect(publish(agent)).resolves.toEqual({ success: false, error: LIVE_STORY_ERROR })

    expect(cms.createPost).toHaveBeenCalledTimes(1)
    expect(cms.updatePost).not.toHaveBeenCalled()
    expect(agent.state.cmsPostId).toBe('post-1')
  })

  it('refuses a published story that has not changed', async () => {
    const { agent } = fakeAgent()
    agent.saveDraft('My story', 'The first version.')
    await publish(agent)

    await expect(publish(agent)).resolves.toEqual({ success: false, error: LIVE_STORY_ERROR })
    expect(cms.createPost).toHaveBeenCalledTimes(1)
  })

  it('marks the story as publishing while it posts, so a second publish is turned away', async () => {
    const { agent } = fakeAgent()
    agent.saveDraft('My story', 'The first version.')
    let release!: () => void
    cms.createPost.mockImplementationOnce(async (input: { slug: string; title: string }) => {
      await new Promise<void>((resolve) => (release = resolve))
      return { id: 'post-1', slug: input.slug, title: input.title }
    })

    const first = publish(agent)
    expect(agent.state.writingPhase).toBe('publishing')
    await expect(publish(agent)).resolves.toMatchObject({ success: false })
    await vi.waitFor(() => expect(cms.createPost).toHaveBeenCalledTimes(1))
    release()

    await expect(first).resolves.toMatchObject({ success: true, postId: 'post-1' })
    expect(cms.createPost).toHaveBeenCalledTimes(1)
    expect(agent.state.writingPhase).toBe('published')
  })

  it('puts the phase back when the publish fails, so the writer can try again', async () => {
    const { agent } = fakeAgent()
    agent.saveDraft('My story', 'The first version.')
    cms.createPost.mockRejectedValueOnce(new Error('CMS is down'))

    await expect(publish(agent)).resolves.toEqual({ success: false, error: 'Failed to publish: CMS is down' })
    expect(agent.state).toMatchObject({ writingPhase: 'revising', cmsPostId: null })

    await expect(publish(agent)).resolves.toMatchObject({ success: true })
  })

  it('refuses while the room is publishing the story', async () => {
    const { agent } = fakeAgent()
    agent.saveDraft('My story', 'The first version.')
    agent.state = { ...agent.state, writingPhase: 'publishing' }

    await expect(publish(agent)).resolves.toMatchObject({ success: false })
    expect(cms.createPost).not.toHaveBeenCalled()
  })

  it("credits the blog's default author when the writer names none", async () => {
    const { agent } = fakeAgent({ defaultAuthor: 'Jane Smith' })
    agent.saveDraft('My story', 'The first version.')

    await expect(publish(agent, { slug: 'my-story' })).resolves.toMatchObject({ success: true })
    expect(cms.createPost).toHaveBeenCalledWith(expect.objectContaining({ author: 'Jane Smith' }))
  })

  it('refuses once the blog has used its weekly posts, and leaves the story as it was', async () => {
    const { agent, updateSession } = fakeAgent({ publishedThisWeek: 3 })
    agent.saveDraft('My story', 'The first version.')

    const result = await publish(agent)
    expect(result).toMatchObject({ success: false })
    expect(result.success === false && result.error).toContain('Creator plan allows up to 3 posts per week')
    expect(cms.createPost).not.toHaveBeenCalled()
    expect(updateSession).not.toHaveBeenCalled()
    expect(agent.state.writingPhase).toBe('revising')
  })
})

describe('writer prompt for a live story', () => {
  it('tells the writer to use Update post in every phase of a live story, not just right after publishing', () => {
    for (const phase of ['published', 'revising', 'drafting'] as const) {
      const prompt = buildSystemPrompt({ phase, live: true })
      expect(prompt).toContain('## Live Story')
      expect(prompt).toContain('"Update post"')
    }
    expect(buildSystemPrompt({ phase: 'revising' })).not.toContain('## Live Story')
  })
})
