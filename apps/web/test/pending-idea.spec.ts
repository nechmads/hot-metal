import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { savePendingIdea, takePendingIdea, PENDING_IDEA_MAX_LENGTH } from '../src/lib/pending-idea'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    map,
  }
}

describe('pending idea', () => {
  let storage: ReturnType<typeof memoryStorage>

  beforeEach(() => {
    storage = memoryStorage()
    vi.stubGlobal('localStorage', storage)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('hands back the saved idea once', () => {
    savePendingIdea('  Why my first price was wrong  ')
    expect(takePendingIdea()).toBe('Why my first price was wrong')
    expect(takePendingIdea()).toBeNull()
  })

  it('saving an empty idea clears an older one', () => {
    savePendingIdea('first')
    savePendingIdea('   ')
    expect(takePendingIdea()).toBeNull()
  })

  it('drops an idea older than a day', () => {
    savePendingIdea('stale')
    expect(takePendingIdea(Date.now() + 25 * 60 * 60 * 1000)).toBeNull()
    expect(storage.map.size).toBe(0)
  })

  it('caps the length', () => {
    savePendingIdea('x'.repeat(PENDING_IDEA_MAX_LENGTH + 50))
    expect(takePendingIdea()).toHaveLength(PENDING_IDEA_MAX_LENGTH)
  })

  it('ignores malformed entries and unavailable storage', () => {
    storage.setItem('hotmetal:pending-idea', '{not json')
    expect(takePendingIdea()).toBeNull()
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
    expect(() => savePendingIdea('idea')).not.toThrow()
    expect(takePendingIdea()).toBeNull()
  })
})
