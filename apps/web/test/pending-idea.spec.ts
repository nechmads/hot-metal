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
    vi.stubGlobal('sessionStorage', storage)
    vi.stubGlobal('localStorage', memoryStorage())
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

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

  it('expires at 30 minutes and removes the entry', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000)
    savePendingIdea('stale')
    expect(takePendingIdea(1_000 + 30 * 60 * 1000)).toBeNull()
    expect(storage.map.size).toBe(0)
  })

  it('does not prefill a different tab or use the old persistent entry', () => {
    savePendingIdea('same tab only')
    const otherTab = memoryStorage()
    vi.stubGlobal('sessionStorage', otherTab)
    localStorage.setItem('hotmetal:pending-idea', JSON.stringify({ text: 'old', at: Date.now() }))
    expect(takePendingIdea()).toBeNull()
    expect(localStorage.getItem('hotmetal:pending-idea')).toBeNull()

    vi.stubGlobal('sessionStorage', storage)
    expect(takePendingIdea()).toBe('same tab only')
  })

  it('caps the length', () => {
    savePendingIdea('x'.repeat(PENDING_IDEA_MAX_LENGTH + 50))
    expect(takePendingIdea()).toHaveLength(PENDING_IDEA_MAX_LENGTH)
  })

  it('ignores malformed entries and unavailable storage', () => {
    storage.setItem('hotmetal:pending-idea', '{not json')
    expect(takePendingIdea()).toBeNull()
    vi.stubGlobal('sessionStorage', {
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
