/**
 * The writing room's split between the conversation (left) and the draft
 * (right). The split is the conversation's share of the room's width, 0–1.
 * It starts even and the writer can drag it; the choice is remembered in
 * localStorage on this device.
 */

export const DEFAULT_SPLIT = 0.5
/** Narrower than this and the conversation's step chips and message box don't fit. */
export const MIN_CHAT_PX = 320
/** Narrower than this and the draft's column of text gets too cramped to read. */
export const MIN_DOC_PX = 360

const KEY = 'hotmetal:v2:chat-split'

/**
 * Keeps both panes at least their minimum width in a room `width` pixels wide.
 * A room too narrow for both minimums gets an even split.
 */
export function clampSplit(split: number, width: number): number {
  if (!Number.isFinite(split)) return DEFAULT_SPLIT
  if (!(width > 0)) return Math.min(0.9, Math.max(0.1, split))
  const lo = MIN_CHAT_PX / width
  const hi = 1 - MIN_DOC_PX / width
  if (lo > hi) return DEFAULT_SPLIT
  return Math.min(hi, Math.max(lo, split))
}

export function readSplit(): number {
  try {
    const stored = Number(localStorage.getItem(KEY))
    return stored > 0 && stored < 1 ? stored : DEFAULT_SPLIT
  } catch {
    return DEFAULT_SPLIT
  }
}

export function writeSplit(split: number): void {
  try {
    if (split === DEFAULT_SPLIT) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, split.toFixed(4))
  } catch {
    // Private mode or storage full: the split just isn't remembered.
  }
}
