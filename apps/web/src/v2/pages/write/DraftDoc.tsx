import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { MemoizedMarkdown } from '@/components/memoized-markdown'
import { TiptapEditor, type TiptapEditorHandle } from '@/components/draft/TiptapEditor'
import { templateImageSize } from '@hotmetal/content-core'
import type { Session } from '@/lib/types'
import { Icon } from '../../icons'
import { Popover } from '../../shell/Popover'
import { BlogTag } from '../../shell/BlogTag'
import { useV2 } from '../../shell/V2Context'
import { CoverImage, ImageDialog, type ImageTarget } from './CoverImage'
import { DraftFeedback } from './DraftFeedback'
import { MovePicker } from './MovePicker'
import type { SaveStatus, useDraft } from './useDraft'
import type { FeedbackState } from './useFeedback'

type DraftState = ReturnType<typeof useDraft>

interface Citation {
  url: string
  title?: string
}

/** The draft's sources, once each, in the order the partner cited them. */
export function parseSources(json: string | null): Citation[] {
  if (!json) return []
  try {
    const raw: unknown = JSON.parse(json)
    if (!Array.isArray(raw)) return []
    const seen = new Map<string, Citation>()
    for (const c of raw as Citation[]) {
      if (!c || typeof c.url !== 'string' || !/^https?:\/\//i.test(c.url)) continue
      const key = c.url.toLowerCase().replace(/\/+$/, '')
      if (!seen.has(key)) seen.set(key, c)
    }
    return [...seen.values()]
  } catch {
    return []
  }
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

const SAVE_TEXT: Record<SaveStatus, string> = {
  idle: '',
  unsaved: 'Editing…',
  saving: 'Saving…',
  saved: 'Saved',
  failed: 'Couldn’t save. Retrying…',
  stuck: 'Couldn’t save. Press Done to try again',
  empty: 'A draft can’t be empty',
}

function VersionMenu({ draft, locked }: { draft: DraftState; locked: boolean }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const list = draft.drafts ?? []
  if (!list.length || draft.selected === null) return null
  const latest = list[list.length - 1].version
  // Feedback is written on the latest version, so the version stays put meanwhile.
  if (list.length === 1 || locked) return <span className="vers static">Version {draft.selected}</span>
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="vers"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Version {draft.selected}
        {draft.selected !== latest && <span className="old">· older</span>}
        <Icon name="down" small />
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="Versions">
          <div className="cap" aria-hidden="true">
            Versions
          </div>
          {[...list].reverse().map((d) => (
            <button
              key={d.version}
              type="button"
              role="menuitemradio"
              aria-checked={d.version === draft.selected}
              onClick={() => {
                setOpen(false)
                anchor.current?.focus()
                void draft.select(d.version)
              }}
            >
              <span className="vline">
                <b>
                  Version {d.version}
                  {d.version === latest ? ' · latest' : ''}
                </b>
                <small>{d.word_count.toLocaleString()} words</small>
              </span>
              {d.version === draft.selected && (
                <span className="tk">
                  <Icon name="check" small />
                </span>
              )}
            </button>
          ))}
        </Popover>
      )}
    </>
  )
}

/** The title while editing: a text box that grows with it. */
function TitleInput({ initial, onChange }: { initial: string; onChange: (title: string) => void }) {
  const [value, setValue] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  const fit = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }
  useEffect(fit, [])
  return (
    <textarea
      ref={ref}
      className="titlein"
      rows={1}
      aria-label="Title"
      value={value}
      onChange={(e) => {
        setValue(e.target.value)
        onChange(e.target.value.replace(/\s*\n\s*/g, ' '))
        fit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.preventDefault()
      }}
    />
  )
}

interface DraftDocProps {
  session: Session
  draft: DraftState
  published: boolean
  /** The partner is writing the first draft right now. */
  writing: boolean
  onMoved: (session: Session) => void
  /** The featured image was set or removed. */
  onCover: (url: string | null) => void
  feedback: FeedbackState
}

/** While editing: puts an image into the draft where the cursor is, uploaded or made. */
function InlineImageButton({ sessionId, editor }: { sessionId: string; editor: RefObject<TiptapEditorHandle | null> }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState(false)
  const [making, setMaking] = useState<ImageTarget | null>(null)
  const [uploading, setUploading] = useState(false)
  const inserted = useRef(false)
  const closeMenu = useCallback(() => setMenu(false), [])
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file || !editor.current) return
          setUploading(true)
          try {
            await editor.current.uploadImage(file)
          } finally {
            setUploading(false)
          }
        }}
      />
      <button
        ref={anchor}
        type="button"
        className="vbtn ghost sm"
        aria-haspopup="menu"
        aria-expanded={menu}
        aria-busy={uploading || undefined}
        aria-disabled={uploading || undefined}
        title="Add an image where your cursor is. You can also paste or drop one."
        onClick={() => !uploading && setMenu((m) => !m)}
      >
        <Icon name="image" small /> {uploading ? 'Adding…' : 'Image'}
      </button>
      {menu && (
        <Popover anchorRef={anchor} onClose={closeMenu} label="Add an image">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false)
              input.current?.click()
            }}
          >
            <Icon name="upload" small /> Upload
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(false)
              setMaking({ kind: 'inline', context: editor.current?.textAroundCursor() ?? { before: '', after: '' } })
            }}
          >
            <Icon name="spark" small /> Generate
          </button>
        </Popover>
      )}
      {making && (
        <ImageDialog
          sessionId={sessionId}
          target={making}
          onUse={({ url, alt }) => {
            if (!editor.current) throw new Error('The editor closed. Open Edit and try again.')
            editor.current.insertImage(url, alt)
            inserted.current = true
          }}
          onClose={() => {
            setMaking(null)
            // After an insert the cursor stays in the draft, after the image.
            if (!inserted.current) anchor.current?.focus()
            inserted.current = false
          }}
        />
      )}
    </>
  )
}

/** The story itself: where it's going, the title, and the latest draft. */
export function DraftDoc({ session, draft, published, writing, onMoved, onCover, feedback }: DraftDocProps) {
  const { pubs } = useV2()
  const editor = useRef<TiptapEditorHandle>(null)
  const article = useRef<HTMLElement>(null)
  const prose = useRef<HTMLDivElement>(null)
  const { content, editing } = draft
  const title = content?.title?.trim() || session.title?.trim() || 'Untitled story'
  const sources = editing ? [] : parseSources(content?.citations ?? null)
  const hasDrafts = !!draft.drafts?.length
  const latest = draft.drafts?.length ? draft.drafts[draft.drafts.length - 1].version : null
  /** Feedback is for the latest version, as it reads (not while editing it). */
  const canFeedback = !!content && content.version === latest && draft.selected === latest && !editing
  const feedbackOn = feedback.active && canFeedback && !draft.loadingContent
  const noteCount = feedback.notes.length

  let body
  if (draft.drafts === null) {
    body = draft.listFailed ? (
      <p className="error-line left">
        Couldn’t load the draft.{' '}
        <button type="button" className="vbtn ghost sm" onClick={draft.retryList}>
          Try again
        </button>
      </p>
    ) : null
  } else if (!hasDrafts) {
    body = (
      <>
        <div className="skel" aria-hidden="true">
          <i style={{ width: '94%' }} />
          <i style={{ width: '88%' }} />
          <i style={{ width: '97%' }} />
          <i style={{ width: '62%' }} />
        </div>
        <p className="skel-cap">
          {writing ? 'Writing the first draft…' : 'Your draft shows up here once we’ve talked it through.'}
        </p>
      </>
    )
  } else if (draft.contentFailed) {
    body = (
      <p className="error-line left">
        Couldn’t load this version.{' '}
        <button type="button" className="vbtn ghost sm" onClick={draft.retryContent}>
          Try again
        </button>
      </p>
    )
  } else if (content) {
    body = editing ? (
      <div className="vprose editing">
        <TiptapEditor ref={editor} sessionId={session.id} content={draft.editorSeed} onUpdate={draft.edit} />
      </div>
    ) : (
      <div ref={prose} className={`vprose${draft.loadingContent ? ' switching' : ''}${feedbackOn ? ' feedback' : ''}`}>
        <MemoizedMarkdown content={content.content} id={`v2-draft-${content.version}`} />
      </div>
    )
  }

  return (
    <article ref={article} className="doc st" aria-busy={draft.loadingContent}>
      {hasDrafts && content && (
        <div className="docmeta">
          <VersionMenu draft={draft} locked={feedback.active} />
          <span className="words">{content.word_count.toLocaleString()} words</span>
          <span className="grow" />
          {draft.listFailed && (
            <button type="button" className="vbtn ghost sm" onClick={draft.retryList}>
              Couldn’t check for new versions · Try again
            </button>
          )}
          {(editing || ['failed', 'stuck'].includes(draft.saveStatus)) && (
            <span className={`savest ${draft.saveStatus}`} role="status">
              {editing || draft.saveStatus !== 'stuck' ? SAVE_TEXT[draft.saveStatus] : 'Couldn’t save your last edits'}
            </span>
          )}
          {editing && content && !draft.loadingContent && <InlineImageButton sessionId={session.id} editor={editor} />}
          {!editing && (
            <button
              type="button"
              className={`vbtn sm fbtoggle ${feedback.active ? 'line on' : 'ghost'}`}
              aria-pressed={feedback.active}
              onClick={feedback.active ? feedback.stop : feedback.start}
              disabled={!feedback.active && !canFeedback}
              title={
                feedback.active
                  ? 'Leave feedback mode (notes are kept)'
                  : canFeedback
                    ? 'Select text and leave notes, then send them together'
                    : 'Switch to the latest version to give feedback'
              }
            >
              <Icon name="comment" small /> Feedback
              {noteCount > 0 && <span className="fbcount">{noteCount}</span>}
            </button>
          )}
          {/* A live story can be edited too: the post changes only when it's updated. */}
          {editing ? (
            <button type="button" className="vbtn line sm" onClick={() => void draft.stopEditing()}>
              <Icon name="check" small /> Done
            </button>
          ) : (
            // Editing by hand and leaving notes don't mix: notes point at text the edit could change.
            !feedback.active && (
              <button type="button" className="vbtn ghost sm" onClick={draft.startEditing} disabled={!draft.canEdit}>
                <Icon name="pen" small /> Edit
              </button>
            )
          )}
        </div>
      )}
      <div className="where">
        {published ? (
          <BlogTag pub={pubs?.find((p) => p.id === session.publicationId)} />
        ) : (
          <MovePicker session={session} onMoved={onMoved} />
        )}
      </div>
      <CoverImage
        sessionId={session.id}
        url={session.featuredImageUrl}
        shape={templateImageSize(pubs?.find((p) => p.id === session.publicationId)?.templateId)}
        hasDraft={hasDrafts}
        published={published}
        onChange={onCover}
      />
      {editing && content ? (
        <TitleInput key={content.version} initial={draft.titleSeed || session.title || ''} onChange={draft.rename} />
      ) : (
        <h1 className={title === 'Untitled story' ? 'untitled' : undefined}>{title}</h1>
      )}
      {body}
      {feedbackOn && content && <DraftFeedback root={prose} article={article} feedback={feedback} version={content.version} />}
      {sources.length > 0 && (
        <details className="sources">
          <summary>
            {sources.length} source{sources.length === 1 ? '' : 's'}
          </summary>
          <ol>
            {sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title?.trim() || host(s.url)}
                </a>
                <span className="faint"> · {host(s.url)}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  )
}
