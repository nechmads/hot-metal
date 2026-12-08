import { useCallback, useEffect, useMemo, useState } from 'react'
import { inOrder, readFeedback, writeFeedback, type FeedbackBatch, type FeedbackNote } from './feedback'

let nextId = 0
const newId = () => `n${Date.now().toString(36)}${(nextId++).toString(36)}`

/**
 * Feedback mode in the writing room: whether it's on, the notes written so
 * far (kept on this device until sent or discarded), and which note's box is
 * open. Notes belong to the version they were written on; the first note or
 * the note on the whole draft sets it.
 */
export function useFeedback(sessionId: string) {
  const [active, setActive] = useState(false)
  const [batch, setBatch] = useState<FeedbackBatch | null>(() => readFeedback(sessionId))
  /** The note whose box is open, if any. */
  const [openId, setOpenId] = useState<string | null>(null)
  /** Notes whose passage isn't in the draft on screen any more (it was rewritten). */
  const [missing, setMissingState] = useState<string[]>([])
  const setMissing = useCallback((ids: string[]) => {
    setMissingState((was) => (was.length === ids.length && was.every((id, i) => id === ids[i]) ? was : ids))
  }, [])

  useEffect(() => writeFeedback(sessionId, batch), [sessionId, batch])

  const add = useCallback((version: number, note: Omit<FeedbackNote, 'id'>) => {
    const id = newId()
    setBatch((b) => ({ version: b?.version ?? version, general: b?.general ?? '', notes: [...(b?.notes ?? []), { ...note, id }] }))
    return id
  }, [])

  const update = useCallback((id: string, text: string) => {
    setBatch((b) => (b ? { ...b, notes: b.notes.map((n) => (n.id === id ? { ...n, text } : n)) } : b))
  }, [])

  const remove = useCallback((id: string) => {
    setBatch((b) => (b ? { ...b, notes: b.notes.filter((n) => n.id !== id) } : b))
    setOpenId((o) => (o === id ? null : o))
  }, [])

  const setGeneral = useCallback((version: number, general: string) => {
    setBatch((b) => ({ version: b?.version ?? version, notes: b?.notes ?? [], general }))
  }, [])

  const clear = useCallback(() => {
    setBatch(null)
    setOpenId(null)
  }, [])

  const start = useCallback(() => setActive(true), [])
  const stop = useCallback(() => {
    setActive(false)
    setOpenId(null)
  }, [])

  const notes = useMemo(() => inOrder(batch?.notes ?? []), [batch])

  return { active, start, stop, batch, notes, openId, setOpenId, missing, setMissing, add, update, remove, setGeneral, clear }
}

export type FeedbackState = ReturnType<typeof useFeedback>
