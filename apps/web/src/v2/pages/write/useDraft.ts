import { useCallback, useEffect, useRef, useState } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { fetchDraft, fetchDrafts, updateDraft } from '@/lib/api'
import type { Draft, DraftContent } from '@/lib/types'

const AUTOSAVE_MS = 1500
const RETRY_MS = 5000
/** Automatic retries after a failed save; after that the writer retries with Done or by typing. */
const MAX_RETRIES = 3

/** `empty`: the body was cleared, and a draft can't be saved empty. */
export type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'failed' | 'stuck' | 'empty'

/** Hand edits to one version not saved yet. */
interface PendingEdits {
  markdown?: string
  title?: string
  /** The version's text when editing started, sent with a title-only change. */
  base: string
}

/** What `refresh()` found when the partner saved a new version mid-edit. */
export type NewVersionNotice = null | { editedVersion: number; saved: boolean }

/**
 * A story's draft versions, the one on screen, and hand edits to it.
 *
 * `refresh()` runs whenever the writing partner may have saved; the newest
 * version is shown as soon as it exists. Hand edits save on their own after a
 * short pause, always to the version they were made in (pending edits are kept
 * per version). If the partner saves a new version mid-edit, editing ends and
 * the edits are saved to their own version; refresh reports this so the room
 * can say so.
 */
export function useDraft(sessionId: string) {
  /** null until the first load; [] when nothing is drafted yet. */
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [content, setContent] = useState<DraftContent | null>(null)
  const [contentFailed, setContentFailed] = useState(false)
  const [contentAttempt, setContentAttempt] = useState(0)
  /** The version list couldn't load (it is never an error just for having no drafts). */
  const [listFailed, setListFailed] = useState(false)
  const [editing, setEditing] = useState(false)
  /**
   * The text the editor starts from. It never changes while editing, so a
   * save response can't push older text back into the editor.
   */
  const [editorSeed, setEditorSeed] = useState('')
  /** The title box's starting text, the same way. */
  const [titleSeed, setTitleSeed] = useState('')
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')

  const newest = useRef(0)
  /** The version list has loaded once: newer versions after that were written while the room was open. */
  const listed = useRef(false)
  /** Versions whose hand edits were already reported (once each per visit). */
  const editsReported = useRef(new Set<number>())
  /** Each refresh's number, so an answer that arrives after a newer request's is dropped. */
  const requestSeq = useRef(0)
  const selectedRef = useRef<number | null>(null)
  const editingRef = useRef(false)
  const contentRef = useRef<DraftContent | null>(null)
  const pending = useRef(new Map<number, PendingEdits>())
  /**
   * The newest text sent or queued per version, kept only while a save for that
   * version is queued or running: a title-only change typed meanwhile sends it.
   */
  const latestText = useRef(new Map<number, string>())
  /** Versions typed in since editing last started (for the new-version notice). */
  const touched = useRef(new Set<number>())
  const inFlight = useRef<Promise<boolean> | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const retries = useRef(0)
  const listRetry = useRef<number | undefined>(undefined)
  const listRetries = useRef(0)
  const disposed = useRef(false)
  useEffect(() => {
    selectedRef.current = selected
    editingRef.current = editing
    contentRef.current = content
  })

  /** Put edits back under anything typed since, so nothing is lost. */
  const requeue = (version: number, edits: PendingEdits) => {
    const newer = pending.current.get(version)
    pending.current.set(version, newer ? { ...edits, ...newer, base: edits.base } : edits)
  }

  /** Save every version's pending edits now. Resolves false if any are still unsaved. */
  const flush = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current)
    while (inFlight.current) await inFlight.current
    if (!pending.current.size) return true
    const batch = pending.current
    pending.current = new Map()
    setSaveStatus('saving')
    const run = (async () => {
      let failed = false
      let empty = false
      for (const [version, edits] of batch) {
        const markdown = edits.markdown ?? edits.base
        latestText.current.set(version, markdown)
        if (!markdown.trim()) {
          // The server refuses an empty draft. Keep it pending until there's text again.
          requeue(version, edits)
          empty = true
          continue
        }
        try {
          const saved = await updateDraft(sessionId, markdown, edits.title, version)
          if (!pending.current.has(version)) latestText.current.delete(version)
          if (!editsReported.current.has(version)) {
            editsReported.current.add(version)
            AnalyticsManager.track(AnalyticsEvent.DraftEdited, { draftVersion: version })
          }
          // Text and counts for reading later; the editor keeps its own copy.
          setContent((c) => (c && c.version === saved.version ? { ...c, ...saved } : c))
          setDrafts(
            (list) =>
              list?.map((d) =>
                d.version === saved.version ? { ...d, title: saved.title, word_count: saved.word_count } : d,
              ) ?? list,
          )
        } catch {
          requeue(version, edits)
          failed = true
        }
      }
      if (failed && !disposed.current && retries.current < MAX_RETRIES) {
        retries.current++
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => void flush(), RETRY_MS)
        setSaveStatus('failed')
      } else if (failed) {
        setSaveStatus('stuck')
      } else if (empty) {
        setSaveStatus('empty')
      } else {
        retries.current = 0
        setSaveStatus(pending.current.size ? 'unsaved' : 'saved')
      }
      return !failed && !empty
    })()
    inFlight.current = run
    try {
      return await run
    } finally {
      inFlight.current = null
    }
  }, [sessionId])

  const queue = useCallback(
    (change: { markdown?: string; title?: string }) => {
      const version = selectedRef.current
      const loaded = contentRef.current
      if (version === null || !loaded || loaded.version !== version) return
      const current = pending.current.get(version)
      const base = latestText.current.get(version) ?? loaded.content
      pending.current.set(version, { ...(current ?? { base }), ...change })
      if (change.markdown !== undefined) latestText.current.set(version, change.markdown)
      touched.current.add(version)
      retries.current = 0
      setSaveStatus('unsaved')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), AUTOSAVE_MS)
    },
    [flush],
  )
  const edit = useCallback((markdown: string) => queue({ markdown }), [queue])
  const rename = useCallback((title: string) => queue({ title }), [queue])

  const refresh = useCallback(async (): Promise<NewVersionNotice> => {
    const seq = ++requestSeq.current
    let list: Draft[]
    try {
      list = await fetchDrafts(sessionId)
    } catch {
      // No drafts is an empty list, so this is a real failure. Keep what's shown;
      // never treat it as "no drafts" (that would start an idea's opener).
      if (seq === requestSeq.current) {
        setListFailed(true)
        // A missed refresh may hide a new version: try again a few times by itself.
        window.clearTimeout(listRetry.current)
        if (!disposed.current && listRetries.current < MAX_RETRIES) {
          listRetries.current++
          listRetry.current = window.setTimeout(() => void refreshRef.current(), RETRY_MS)
        }
      }
      return null
    }
    // Two refreshes can overlap; only the latest request's answer counts.
    if (seq !== requestSeq.current) return null
    setListFailed(false)
    listRetries.current = 0
    const latest = list.length ? list[list.length - 1].version : 0
    // The writing partner saved a version since the last look (the first look only finds what's there).
    if (listed.current && latest > newest.current)
      AnalyticsManager.track(AnalyticsEvent.DraftCreated, { draftVersion: latest, source: 'chat' })
    listed.current = true
    setDrafts(list)
    if (latest <= newest.current) {
      // Same versions, or fewer: publishing an older version removes the ones after it.
      newest.current = latest
      const on = selectedRef.current
      if ((on === null || on > latest) && latest) setSelected(latest)
      return null
    }
    newest.current = latest
    const editedVersion = editingRef.current ? selectedRef.current : null
    // Close the editor first, so nothing more is typed into the old version.
    setEditing(false)
    setSelected(latest)
    if (editedVersion === null || !touched.current.has(editedVersion)) return null
    await flush()
    const left = pending.current.get(editedVersion)
    if (left && !(left.markdown ?? left.base).trim()) {
      // An emptied body can't be saved and its editor is closed: there is nothing to keep.
      pending.current.delete(editedVersion)
      latestText.current.delete(editedVersion)
      setSaveStatus('idle')
      return null
    }
    return { editedVersion, saved: !left }
  }, [sessionId, flush])

  const refreshRef = useRef(refresh)
  useEffect(() => {
    refreshRef.current = refresh
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (selected === null) return
    let cancelled = false
    setContentFailed(false)
    fetchDraft(sessionId, selected).then(
      (c) => {
        if (!cancelled) setContent(c)
      },
      () => {
        if (!cancelled) setContentFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [sessionId, selected, contentAttempt])

  const select = useCallback(
    async (version: number) => {
      if (editingRef.current) {
        if (!(await flush())) return
        setEditing(false)
      }
      setSelected(version)
    },
    [flush],
  )

  /** Only the version on screen, once fully loaded, can be edited. */
  const canEdit = content !== null && content.version === selected && !contentFailed

  const startEditing = useCallback(() => {
    const c = contentRef.current
    if (!c || c.version !== selectedRef.current) return
    // Edits still waiting to save for this version are what the writer last saw.
    const waiting = pending.current.get(c.version)
    setEditorSeed(waiting?.markdown ?? c.content)
    setTitleSeed(waiting?.title ?? c.title ?? '')
    touched.current = new Set()
    setSaveStatus(pending.current.size ? 'unsaved' : 'idle')
    setEditing(true)
  }, [])

  /** Save and leave edit mode; stays in edit mode (and resolves false) if the save failed. */
  const stopEditing = useCallback(async (): Promise<boolean> => {
    retries.current = 0
    const saved = await flush()
    if (saved) setEditing(false)
    return saved
  }, [flush])

  // Save what's left when the room closes (once, no retries), and warn before a reload loses it.
  useEffect(() => {
    disposed.current = false
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current.size || inFlight.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      disposed.current = true
      window.removeEventListener('beforeunload', warn)
      window.clearTimeout(timer.current)
      window.clearTimeout(listRetry.current)
      if (pending.current.size) void flush()
    }
  }, [flush])

  return {
    drafts,
    selected,
    /** The selected version's text; while another version loads, the previous one stays up. */
    content,
    loadingContent: selected !== null && content?.version !== selected && !contentFailed,
    contentFailed,
    listFailed,
    retryList: () => {
      listRetries.current = 0
      void refresh()
    },
    retryContent: () => setContentAttempt((n) => n + 1),
    refresh,
    select,
    editing,
    canEdit,
    editorSeed,
    titleSeed,
    startEditing,
    stopEditing,
    edit,
    rename,
    saveStatus,
  }
}
