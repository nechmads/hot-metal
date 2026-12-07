import { describe, expect, it } from 'vitest'
import { liveReplyId, toolLine } from '../src/v2/pages/write/tool-line'

describe('toolLine', () => {
  it('shows a step of a running turn as in progress', () => {
    expect(toolLine('save_draft', 'input-available', true)).toEqual({ text: 'Writing the draft…', tone: 'running' })
    expect(toolLine('save_draft', 'input-streaming', true).tone).toBe('running')
  })

  it('shows a step left unfinished by a turn that ended as not finished', () => {
    expect(toolLine('save_draft', 'input-available', false)).toEqual({ text: 'Writing the draft didn’t finish', tone: 'stopped' })
    expect(toolLine('search_web', 'input-streaming', false).tone).toBe('stopped')
  })

  it('shows finished and failed steps the same whether or not the turn is running', () => {
    for (const live of [true, false]) {
      expect(toolLine('save_draft', 'output-available', live)).toEqual({ text: 'Saved a new version', tone: 'done' })
      expect(toolLine('save_draft', 'output-error', live)).toEqual({ text: 'Writing the draft didn’t work', tone: 'failed' })
      expect(toolLine('save_draft', 'output-denied', live).tone).toBe('failed')
    }
  })

  it('shows a step that finished but reports a failure as failed, like a refused publish', () => {
    expect(toolLine('publish_to_cms', 'output-available', false, { success: false, error: 'already published' })).toEqual({
      text: 'Publishing didn’t work',
      tone: 'failed',
    })
    expect(toolLine('search_web', 'output-available', true, { success: false }).tone).toBe('failed')
    expect(toolLine('publish_to_cms', 'output-available', false, { success: true, postId: 'p1' })).toEqual({
      text: 'Published',
      tone: 'done',
    })
    expect(toolLine('save_draft', 'output-available', false, { version: 2 }).tone).toBe('done')
  })

  it('names an unknown tool from its id', () => {
    expect(toolLine('make_coffee', 'output-available', false).text).toBe('make coffee')
    expect(toolLine('make_coffee', 'input-available', false).text).toBe('make coffee didn’t finish')
  })
})

describe('liveReplyId', () => {
  const idle = { status: 'ready', serverStreaming: false, recovering: false }
  const me = (id: string) => ({ id, role: 'user' })
  const them = (id: string) => ({ id, role: 'assistant' })

  it('has no live reply when no turn is going, so a dead last reply stops spinning', () => {
    expect(liveReplyId([me('u1'), them('a1')], idle)).toBeNull()
    expect(liveReplyId([me('u1'), them('a1')], { ...idle, status: 'error' })).toBeNull()
  })

  it('is the last reply while this tab’s reply streams', () => {
    expect(liveReplyId([me('u1'), them('a1'), me('u2'), them('a2')], { ...idle, status: 'streaming' })).toBe('a2')
  })

  it('stays on this tab’s streaming reply when a message sent from elsewhere is drawn after it', () => {
    expect(liveReplyId([me('u1'), them('a1'), me('queued')], { ...idle, status: 'streaming' })).toBe('a1')
  })

  it('is a last-message reply while waiting (a reconnect mid-reply)', () => {
    expect(liveReplyId([me('u1'), them('a1')], { ...idle, status: 'submitted' })).toBe('a1')
  })

  it('does not bring back an old dead reply while a new send waits for its answer', () => {
    expect(liveReplyId([me('u1'), them('a1'), me('u2')], { ...idle, status: 'submitted' })).toBeNull()
  })

  it('stays on a turn streaming from elsewhere after the writer sends something', () => {
    expect(liveReplyId([me('u1'), them('a1'), me('u2')], { ...idle, serverStreaming: true })).toBe('a1')
    expect(liveReplyId([me('u1'), them('a1'), me('u2')], { ...idle, status: 'submitted', serverStreaming: true })).toBe('a1')
  })

  it('is the reply being recovered after a deploy', () => {
    expect(liveReplyId([me('u1'), them('a1')], { ...idle, recovering: true })).toBe('a1')
  })

  it('is nothing for a conversation with no replies', () => {
    expect(liveReplyId([me('u1')], { ...idle, serverStreaming: true })).toBeNull()
    expect(liveReplyId([], { ...idle, status: 'submitted' })).toBeNull()
  })
})
