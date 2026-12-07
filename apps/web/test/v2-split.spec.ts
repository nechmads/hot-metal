import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clampSplit, DEFAULT_SPLIT, MIN_CHAT_PX, MIN_DOC_PX, readSplit, writeSplit } from '../src/v2/lib/split'

describe('clampSplit', () => {
  it('leaves a split that fits both panes alone', () => {
    expect(clampSplit(0.5, 1200)).toBe(0.5)
    expect(clampSplit(0.6, 1200)).toBe(0.6)
  })

  it('keeps the conversation and the draft at their minimum widths', () => {
    expect(clampSplit(0.05, 1200) * 1200).toBeCloseTo(MIN_CHAT_PX)
    expect((1 - clampSplit(0.95, 1200)) * 1200).toBeCloseTo(MIN_DOC_PX)
  })

  it('splits evenly when the room is too narrow for both minimums', () => {
    expect(clampSplit(0.2, MIN_CHAT_PX + MIN_DOC_PX - 1)).toBe(DEFAULT_SPLIT)
  })

  it('falls back to an even split for a value that is not a number', () => {
    expect(clampSplit(Number.NaN, 1200)).toBe(DEFAULT_SPLIT)
  })
})

describe('readSplit / writeSplit', () => {
  let store: Map<string, string>
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('starts even and remembers a dragged split', () => {
    expect(readSplit()).toBe(DEFAULT_SPLIT)
    writeSplit(0.62)
    expect(readSplit()).toBeCloseTo(0.62)
  })

  it('forgets the split when it is put back to even', () => {
    writeSplit(0.3)
    writeSplit(DEFAULT_SPLIT)
    expect(store.size).toBe(0)
    expect(readSplit()).toBe(DEFAULT_SPLIT)
  })

  it('ignores a stored value out of range or not a number', () => {
    store.set('hotmetal:v2:chat-split', '1.4')
    expect(readSplit()).toBe(DEFAULT_SPLIT)
    store.set('hotmetal:v2:chat-split', 'wide')
    expect(readSplit()).toBe(DEFAULT_SPLIT)
  })

  it('still works when storage is unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    })
    expect(readSplit()).toBe(DEFAULT_SPLIT)
    expect(() => writeSplit(0.4)).not.toThrow()
  })
})
