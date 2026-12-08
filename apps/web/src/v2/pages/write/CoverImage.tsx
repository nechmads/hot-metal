import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import type { ImageSize } from '@hotmetal/content-core'
import { generateImagePrompt, generateImages, selectFeaturedImage, uploadInlineImage } from '@/lib/api'
import type { GeneratedImage } from '@/lib/types'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { Dialog } from '../../shell/Dialog'
import { useV2 } from '../../shell/V2Context'

/** What the server makes per request (`IMAGE_COUNT` in `api/images.ts`). */
const OPTIONS = 4
const MAX_UPLOAD = 5 * 1024 * 1024
const UPLOAD_TYPES = 'image/jpeg,image/png,image/webp,image/gif'

/** A file the server will take, or why not. */
export function uploadProblem(file: File): string | null {
  if (!UPLOAD_TYPES.split(',').includes(file.type)) return 'Use a JPEG, PNG, WebP or GIF image.'
  if (file.size > MAX_UPLOAD) return 'That image is over 5 MB. Try a smaller one.'
  return null
}

interface CoverImageProps {
  sessionId: string
  url: string | null
  /** The shape the story's blog shows its image in, which is what the server makes. */
  shape: ImageSize
  /** The story has a draft to describe. */
  hasDraft: boolean
  /**
   * The story is live. Its image can still be changed (the post takes it when
   * updated), but not removed: updating a post can't take its image away.
   */
  published: boolean
  onChange: (url: string | null) => void
}

/**
 * The story's featured image, above the title: shown when there is one, with
 * Change and Remove; otherwise an "Add an image" button once there's a draft.
 */
export function CoverImage({ sessionId, url, shape, hasDraft, published, onChange }: CoverImageProps) {
  const { toast } = useV2()
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState(false)

  const remove = async () => {
    if (removing) return
    setRemoving(true)
    try {
      await selectFeaturedImage(sessionId, null)
      onChange(null)
      toast('Image removed.')
    } catch (err) {
      toast(errorText(err, 'Couldn’t remove the image. Try again.'), 'error')
    } finally {
      setRemoving(false)
    }
  }

  // Kept outside the branches below so choosing an image (which swaps the
  // button for the figure) doesn't remount the dialog mid-close.
  const dialog = open && <CoverDialog sessionId={sessionId} shape={shape} onChosen={onChange} onClose={() => setOpen(false)} />

  let shown = null
  if (url) {
    shown = (
      // Never taller than 2:1 above the title, but a wider blog shape (One
      // Signal's 16:5 strip) is shown whole rather than cropped further.
      <figure className={`cover${removing ? ' going' : ''}`} style={{ aspectRatio: Math.max(shape.width / shape.height, 2) }}>
        <img src={url} alt="" />
        <figcaption className="coveract">
          <button type="button" className="vbtn sm" onClick={() => setOpen(true)}>
            <Icon name="image" small /> Change
          </button>
          {!published && (
            <button type="button" className="vbtn sm" aria-busy={removing || undefined} onClick={() => void remove()}>
              <Icon name="trash" small /> {removing ? 'Removing…' : 'Remove'}
            </button>
          )}
        </figcaption>
      </figure>
    )
  } else if (hasDraft) {
    shown = (
      <button type="button" className="addcover" onClick={() => setOpen(true)}>
        <Icon name="image" small /> Add an image
      </button>
    )
  }
  return (
    <>
      {shown}
      {dialog}
    </>
  )
}

type Phase = 'describe' | 'making' | 'choose'

/** Describe an image (the partner suggests a description), make options, pick one; or upload your own. */
function CoverDialog({
  sessionId,
  shape,
  onChosen,
  onClose,
}: {
  sessionId: string
  shape: ImageSize
  onChosen: (url: string) => void
  onClose: () => void
}) {
  const { toast } = useV2()
  const heading = useId()
  const promptId = useId()
  const [prompt, setPrompt] = useState('')
  const [suggesting, setSuggesting] = useState(true)
  // The partner's suggestion, to tell whether the writer made their own.
  const [suggestion, setSuggestion] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('describe')
  const [options, setOptions] = useState<GeneratedImage[]>([])
  const [chosen, setChosen] = useState<string | null>(null)
  const [busy, setBusy] = useState<'saving' | 'uploading' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  // Answers that arrive after the dialog closed are dropped.
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  // The partner reads the draft and suggests a description to start from.
  useEffect(() => {
    generateImagePrompt(sessionId).then(
      ({ prompt: suggested }) => {
        if (!live.current) return
        setPrompt((p) => (p.trim() ? p : suggested))
        setSuggestion(suggested)
        setSuggesting(false)
      },
      () => live.current && setSuggesting(false),
    )
  }, [sessionId])

  const make = async () => {
    const text = prompt.trim()
    if (!text || phase === 'making') return
    setPhase('making')
    setError(null)
    setChosen(null)
    AnalyticsManager.track(AnalyticsEvent.ImageGenerationStarted, { promptSource: text === suggestion?.trim() ? 'ai' : 'manual' })
    try {
      const { images } = await generateImages(sessionId, text)
      if (!live.current) return
      setOptions(images)
      setPhase('choose')
    } catch (err) {
      if (!live.current) return
      setError(errorText(err, 'Couldn’t make images right now. Try again.'))
      setPhase(options.length ? 'choose' : 'describe')
    }
  }

  const use = async (imageUrl: string, close: () => void, saved: string) => {
    try {
      const { featuredImageUrl } = await selectFeaturedImage(sessionId, imageUrl)
      onChosen(featuredImageUrl ?? imageUrl)
      toast(saved)
      close()
    } catch (err) {
      if (!live.current) return
      setError(errorText(err, 'Couldn’t save the image. Try again.'))
      setBusy(null)
    }
  }

  const choose = async (close: () => void) => {
    if (!chosen || busy) return
    setBusy('saving')
    setError(null)
    AnalyticsManager.track(AnalyticsEvent.ImageSelected)
    await use(chosen, close, 'Image added.')
  }

  const upload = async (picked: File, close: () => void) => {
    const problem = uploadProblem(picked)
    if (problem) return setError(problem)
    setBusy('uploading')
    setError(null)
    try {
      const { url } = await uploadInlineImage(sessionId, picked)
      await use(url, close, 'Image added.')
    } catch (err) {
      if (!live.current) return
      setError(errorText(err, 'Couldn’t upload that image. Try again.'))
      setBusy(null)
    }
  }

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <div className="coverdlg">
          <h2 id={heading}>Image for this story</h2>
          <p className="dtext">Blogs show it with the story and when it’s shared.</p>

          {phase === 'describe' ? (
            <>
              <label className="dlabel" htmlFor={promptId}>
                Describe the image
              </label>
              <textarea
                id={promptId}
                className="tf"
                rows={4}
                maxLength={1000}
                value={prompt}
                placeholder={suggesting ? 'Reading your draft for an idea…' : 'A quiet harbour at dawn, boats in soft fog'}
                aria-busy={suggesting || undefined}
                onChange={(e) => setPrompt(e.target.value)}
                data-autofocus
              />
            </>
          ) : (
            <div
              // Strips wider than 2:1 get a row each, or four would be too thin to judge.
              className={`opts${shape.width / shape.height > 2 ? ' wide' : ''}`}
              role="group"
              aria-label="Image options"
              aria-busy={phase === 'making' || undefined}
              // Each option in the shape the blog shows it.
              style={{ '--opt-ratio': `${shape.width} / ${shape.height}` } as CSSProperties}
            >
              {phase === 'making'
                ? Array.from({ length: OPTIONS }, (_, i) => <span key={i} className="opt making" aria-hidden="true" />)
                : options.map((img, i) => (
                    <button
                      key={img.id}
                      type="button"
                      className="opt"
                      aria-pressed={chosen === img.url}
                      aria-label={`Option ${i + 1}`}
                      onClick={() => setChosen(img.url)}
                      onDoubleClick={() => {
                        setChosen(img.url)
                        void choose(close)
                      }}
                    >
                      <img src={img.url} alt="" />
                      {chosen === img.url && (
                        <span className="chk">
                          <Icon name="check" small />
                        </span>
                      )}
                    </button>
                  ))}
            </div>
          )}
          {phase === 'making' && (
            <p className="optcap" role="status">
              Making {OPTIONS} options. This can take up to a minute.
            </p>
          )}
          {phase === 'choose' && (
            <div className="optbar">
              <button
                type="button"
                className="vbtn ghost sm"
                aria-disabled={!!busy || undefined}
                onClick={() => !busy && setPhase('describe')}
              >
                <Icon name="pen" small /> Change description
              </button>
              <button type="button" className="vbtn ghost sm" aria-disabled={!!busy || undefined} onClick={() => !busy && void make()}>
                <Icon name="refresh" small /> {OPTIONS} more
              </button>
            </div>
          )}

          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}

          <div className="dact coveract2">
            <input
              ref={file}
              type="file"
              accept={UPLOAD_TYPES}
              hidden
              onChange={(e) => {
                const picked = e.target.files?.[0]
                e.target.value = ''
                if (picked) void upload(picked, close)
              }}
            />
            <button
              type="button"
              className="vbtn ghost"
              aria-disabled={!!busy || phase === 'making' || undefined}
              aria-busy={busy === 'uploading' || undefined}
              onClick={() => !busy && phase !== 'making' && file.current?.click()}
            >
              <Icon name="upload" small /> {busy === 'uploading' ? 'Uploading…' : 'Upload your own'}
            </button>
            <span className="grow" />
            {phase === 'choose' && (
              <button
                type="button"
                className="vbtn solid"
                aria-disabled={!chosen || !!busy || undefined}
                aria-busy={busy === 'saving' || undefined}
                onClick={() => void choose(close)}
              >
                {busy === 'saving' ? 'Saving…' : 'Use this image'}
              </button>
            )}
            {phase === 'describe' && (
              <button
                type="button"
                className="vbtn solid"
                aria-disabled={!prompt.trim() || !!busy || undefined}
                onClick={() => !busy && void make()}
              >
                <Icon name="spark" small /> Make {OPTIONS} options
              </button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  )
}
