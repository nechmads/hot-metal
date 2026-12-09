import { describe, expect, it, vi } from 'vitest'
import { draftImages, droppedImages } from '../src/lib/draft-images'
import { createDraftTools } from '../src/tools/draft-management'
import type { WriterAgent } from '../src/agent/writer-agent'

const A = 'https://images.hotmetalapp.com/sessions/s1/inline/a.png'
const B = 'https://images.hotmetalapp.com/sessions/s1/b.jpg'

describe('draftImages', () => {
  it('finds images with and without a title or angle brackets', () => {
    const md = `Intro\n\n![A chart](${A})\n\nText ![](<${B}> "cap") and [a link](https://x.y)`
    expect(draftImages(md).map(({ alt, url }) => ({ alt, url }))).toEqual([
      { alt: 'A chart', url: A },
      { alt: '', url: B },
    ])
  })

  it('reads escapes and parentheses the way the editor writes them', () => {
    const [img] = draftImages(String.raw`![Shot \[2026\]](https://u/a_\(1\).jpg 'cap')`)
    expect(img).toMatchObject({ alt: 'Shot [2026]', url: 'https://u/a_(1).jpg' })
    expect(draftImages('![x](https://u/File_(1).jpg)')[0].url).toBe('https://u/File_(1).jpg')
    expect(draftImages('[![a](https://u/a.png)](https://l)')).toHaveLength(1)
  })
})

describe('droppedImages', () => {
  it('lists images whose URL is gone, once each', () => {
    const before = `![one](${A})\n\n![two](${B})\n\n![one again](${A})`
    expect(droppedImages(before, `![moved and renamed](${B})`)).toEqual([{ alt: 'one', url: A, markdown: `![one](${A})` }])
    expect(droppedImages(before, before)).toEqual([])
  })

  it('treats an escaped URL and the bare one as the same image', () => {
    expect(droppedImages(String.raw`![x](https://u/a_\(1\).jpg)`, '![x](https://u/a_(1).jpg)')).toEqual([])
  })
})

function fakeAgent(current: string | null) {
  const saveDraft = vi.fn((title: string, content: string) => ({ version: 2, word_count: content.split(/\s+/).length, title }))
  const agent = {
    getCurrentDraft: () => (current === null ? null : { content: current }),
    saveDraft,
  } as unknown as WriterAgent
  return { agent, saveDraft }
}

async function save(agent: WriterAgent, input: Record<string, unknown>) {
  const tool = createDraftTools(agent).save_draft
  return tool.execute!({ title: 'T', ...input } as never, { toolCallId: 't', messages: [] } as never)
}

describe('save_draft', () => {
  it('refuses a version that leaves out an image, and says which', async () => {
    const { agent, saveDraft } = fakeAgent(`Hello\n\n![Chart](${A})`)
    const out = (await save(agent, { content: 'Hello, rewritten' })) as { success: boolean; missingImages: string[] }
    expect(out.success).toBe(false)
    expect(out.missingImages).toEqual([`![Chart](${A})`])
    expect((out as unknown as { missingImageUrls: string[] }).missingImageUrls).toEqual([A])
    expect(saveDraft).not.toHaveBeenCalled()
  })

  it('saves when the image is kept, or listed as removed on purpose', async () => {
    const { agent, saveDraft } = fakeAgent(`Hello\n\n![Chart](${A})`)
    expect(await save(agent, { content: `New\n\n![Better alt](${A})` })).toMatchObject({ success: true })
    expect(await save(agent, { content: 'New', removedImages: [A] })).toMatchObject({ success: true })
    expect(saveDraft).toHaveBeenCalledTimes(2)
  })

  it('accepts a removal listed with the bare URL of an escaped one', async () => {
    const { agent } = fakeAgent(String.raw`![x](https://u/a_\(1\).jpg)`)
    expect(await save(agent, { content: 'New', removedImages: ['https://u/a_(1).jpg'] })).toMatchObject({ success: true })
  })

  it('saves the first draft', async () => {
    const { agent } = fakeAgent(null)
    expect(await save(agent, { content: 'First' })).toMatchObject({ success: true })
  })
})
