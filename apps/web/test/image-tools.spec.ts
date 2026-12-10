import { beforeEach, describe, expect, it, vi } from 'vitest'

const makeStoryImages = vi.fn()
vi.mock('../src/lib/story-images', () => ({ makeStoryImages: (...args: unknown[]) => makeStoryImages(...args) }))

const { createImageTools } = await import('../src/tools/image-tools')
const { buildAutonomousSystemPrompt, buildSystemPrompt } = await import('../src/prompts/system-prompt')
import type { WriterAgent } from '../src/agent/writer-agent'

const URL = 'https://images.example.com/sessions/s1/inline/x.png'

function fakeAgent() {
  return {
    name: 's1',
    state: { userId: 'user_1', publicationId: 'pub-1' },
    getEnv: () => ({}),
    getUserTier: async () => 'growth',
  } as unknown as WriterAgent
}

async function run(input: Record<string, unknown>, trigger: 'agent' | 'scout' = 'agent') {
  const tool = createImageTools(fakeAgent(), trigger).generate_image
  return tool.execute!(
    { prompt: 'A flow diagram with three boxes: Idea → Draft → Published', alt: 'How a story moves', aspect: '16:9', ...input } as never,
    { toolCallId: 't', messages: [] } as never,
  )
}

describe('generate_image', () => {
  beforeEach(() => {
    makeStoryImages.mockReset()
  })

  it('makes one Nano Banana image for the article and returns its Markdown to place', async () => {
    makeStoryImages.mockResolvedValue({ ok: true, images: [{ id: 'x', url: URL }] })
    const out = await run({ alt: 'How a [story] moves\nfrom idea to post' }, 'scout')
    expect(out).toMatchObject({ success: true, markdown: `![How a story moves from idea to post](${URL})` })
    expect(makeStoryImages).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 's1',
        userId: 'user_1',
        userTier: 'growth',
        publicationId: 'pub-1',
        count: 1,
        spec: { model: 'google/nano-banana-3', aspect: '16:9' },
        inline: true,
        trigger: 'scout',
      }),
    )
  })

  it('tells the partner to carry on without images when the day’s are used up', async () => {
    makeStoryImages.mockResolvedValue({ ok: false, status: 429, error: 'x' })
    expect(await run({})).toMatchObject({ success: false, error: expect.stringContaining('Carry on without images') })
  })

  it('reports a refusal without throwing', async () => {
    makeStoryImages.mockResolvedValue({ ok: false, status: 422, error: 'x' })
    expect(await run({})).toMatchObject({ success: false, error: expect.stringContaining('Describe it differently') })
  })

  it('reports an unexpected failure without throwing', async () => {
    makeStoryImages.mockImplementation(async () => {
      throw new Error('boom')
    })
    expect(await run({})).toMatchObject({ success: false })
  })
})

describe('images per turn', () => {
  beforeEach(() => {
    makeStoryImages.mockReset()
    makeStoryImages.mockResolvedValue({ ok: true, images: [{ id: 'x', url: URL }] })
  })

  it('stops one chat turn or Autopilot run from making more than a few', async () => {
    for (const [trigger, cap] of [['agent', 4], ['scout', 3]] as const) {
      makeStoryImages.mockClear()
      const tool = createImageTools(fakeAgent(), trigger).generate_image
      const call = () =>
        tool.execute!({ prompt: 'A flow diagram with three labelled boxes', alt: 'A flow', aspect: '16:9' } as never, { toolCallId: 't', messages: [] } as never)
      // Asked for side by side, as a model can.
      const outs = await Promise.all(Array.from({ length: cap + 2 }, call))
      expect(makeStoryImages).toHaveBeenCalledTimes(cap)
      expect(outs.filter((o) => (o as { success: boolean }).success)).toHaveLength(cap)
      expect(outs[outs.length - 1]).toMatchObject({ success: false, error: expect.stringContaining('enough images') })
    }
  })

  it('passes the run’s stop signal on, so fal stops being waited for', async () => {
    const abortSignal = new AbortController().signal
    await createImageTools(fakeAgent(), 'scout').generate_image.execute!(
      { prompt: 'A flow diagram with three labelled boxes', alt: 'A flow', aspect: '16:9' } as never,
      { toolCallId: 't', messages: [], abortSignal } as never,
    )
    expect(makeStoryImages).toHaveBeenCalledWith(expect.objectContaining({ signal: abortSignal }))
  })
})

describe('the tool sets', () => {
  it('include generate_image only when the blog allows images', async () => {
    const { createAutoWriteToolSet, createToolSet } = await import('../src/tools')
    const agent = fakeAgent()
    expect(createToolSet(agent, { images: true })).toHaveProperty('generate_image')
    expect(createToolSet(agent, { images: false })).not.toHaveProperty('generate_image')
    expect(createAutoWriteToolSet(agent, { images: true })).toHaveProperty('generate_image')
    expect(createAutoWriteToolSet(agent, { images: false })).not.toHaveProperty('generate_image')
  })
})

describe('image guidelines in the writer prompts', () => {
  it('are there only when the blog lets the partner make images', () => {
    expect(buildSystemPrompt({ phase: 'drafting', images: true })).toContain('## Images')
    expect(buildSystemPrompt({ phase: 'drafting' })).not.toContain('## Images')
    expect(buildAutonomousSystemPrompt({ images: true })).toContain('generate_image')
    expect(buildAutonomousSystemPrompt({})).not.toContain('generate_image')
  })

  it('tell the partner when the blog turned its images off, so it doesn’t call it a glitch', () => {
    const off = buildSystemPrompt({ phase: 'revising', imagesOffByBlog: true })
    expect(off).toContain('Partner can add images')
    expect(off).not.toContain('You can make images')
    expect(buildSystemPrompt({ phase: 'revising' })).not.toContain('Partner can add images')
  })

  it('tell Autopilot to save the text before making images', () => {
    expect(buildAutonomousSystemPrompt({ images: true })).toContain('Save the full text draft first')
    expect(buildSystemPrompt({ phase: 'drafting', images: true })).not.toContain('Save the full text draft first')
  })

  it('always tell the partner to keep the images already in the draft', () => {
    expect(buildSystemPrompt({ phase: 'revising' })).toContain('removedImages')
    expect(buildAutonomousSystemPrompt({})).toContain('removedImages')
  })
})
