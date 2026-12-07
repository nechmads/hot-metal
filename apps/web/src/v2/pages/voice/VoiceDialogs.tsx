import { useId, useState, type FormEvent } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { createStyle, deleteStyle, QuotaExceededError, updateStyle } from '@/lib/api'
import type { WritingStyle } from '@/lib/types'
import { errorText } from '../../lib/errors'
import { Dialog } from '../../shell/Dialog'
import { useV2 } from '../../shell/V2Context'

const NAME_MAX = 100
const PROMPT_MAX = 10000

/** A quota refusal says how to get more; anything else as it came. */
export function voiceError(err: unknown, fallback: string): string {
  return err instanceof QuotaExceededError ? `${err.message}. Write to ${err.upgradeEmail} to get more.` : errorText(err, fallback)
}

/**
 * Write a voice by hand, or change one of the writer's own: its name, a line
 * about it, and the instructions the partner follows.
 */
export function VoiceEditDialog({
  style,
  onSaved,
  onClose,
}: {
  /** null: a new voice. */
  style: WritingStyle | null
  onSaved: (style: WritingStyle) => void
  onClose: () => void
}) {
  const { toast } = useV2()
  const heading = useId()
  const ids = { name: useId(), about: useId(), prompt: useId() }
  const [name, setName] = useState(style?.name ?? '')
  const [about, setAbout] = useState(style?.description ?? '')
  const [prompt, setPrompt] = useState(style?.systemPrompt ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = !!name.trim() && !!prompt.trim()

  const save = async (e: FormEvent, close: () => void) => {
    e.preventDefault()
    if (busy || !ready) return
    setBusy(true)
    setError(null)
    try {
      const fields = { name: name.trim(), description: about.trim() }
      const systemPrompt = prompt.trim()
      // The server recomposes a voice whose instructions change, so they're only sent when they did.
      const saved = style
        ? await updateStyle(style.id, systemPrompt === style.systemPrompt?.trim() ? fields : { ...fields, systemPrompt })
        : await createStyle({ ...fields, systemPrompt })
      if (style) AnalyticsManager.track(AnalyticsEvent.StyleUpdated, { styleId: style.id })
      else AnalyticsManager.track(AnalyticsEvent.StyleCreated, { styleId: saved.id, method: 'manual' })
      onSaved(saved)
      toast(style ? 'Voice saved.' : `${saved.name} is ready.`)
      close()
    } catch (err) {
      setError(voiceError(err, 'Couldn’t save the voice. Try again.'))
      setBusy(false)
    }
  }

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <form className="voicedlg" onSubmit={(e) => void save(e, close)}>
          <h2 id={heading}>{style ? 'Edit voice' : 'Describe a voice'}</h2>
          <p className="dtext">
            {style ? 'Changes apply to what the partner writes from now on.' : 'Tell the partner how to write: tone, rhythm, words to use and avoid.'}
          </p>
          <label className="dlabel" htmlFor={ids.name}>
            Name
          </label>
          <input
            id={ids.name}
            className="tf"
            value={name}
            maxLength={NAME_MAX}
            placeholder="My newsletter voice"
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            data-autofocus
          />
          <label className="dlabel" htmlFor={ids.about}>
            About it <span className="faint">(optional)</span>
          </label>
          <input
            id={ids.about}
            className="tf"
            value={about}
            maxLength={200}
            placeholder="Warm, plain-spoken, a little dry"
            autoComplete="off"
            onChange={(e) => setAbout(e.target.value)}
          />
          <label className="dlabel" htmlFor={ids.prompt}>
            How it writes
          </label>
          <textarea
            id={ids.prompt}
            className="tf"
            rows={9}
            value={prompt}
            maxLength={PROMPT_MAX}
            placeholder="Write in the first person, in short paragraphs. Open with a concrete scene, not a summary. Prefer plain words to jargon…"
            onChange={(e) => setPrompt(e.target.value)}
          />
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" onClick={() => !busy && close()}>
              Cancel
            </button>
            <button type="submit" className="vbtn solid" aria-disabled={busy || !ready || undefined} aria-busy={busy || undefined}>
              {busy ? 'Saving…' : style ? 'Save' : 'Create voice'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** Asks before removing one of the writer's voices; whatever used it falls back to the default. */
export function RemoveVoiceDialog({
  style,
  usedBy,
  isDefault,
  onRemoved,
  onClose,
}: {
  style: WritingStyle
  /** Names of the blogs that write in it. */
  usedBy: string[]
  isDefault: boolean
  onRemoved: () => void
  onClose: () => void
}) {
  const { toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await deleteStyle(style.id)
      AnalyticsManager.track(AnalyticsEvent.StyleDeleted, { styleId: style.id, isPrebuilt: style.isPrebuilt })
      onRemoved()
      toast(`${style.name} is removed.`)
      close()
    } catch (err) {
      setError(errorText(err, 'Couldn’t remove the voice. Try again.'))
      setBusy(false)
    }
  }

  const effects = [
    usedBy.length === 1 ? `${usedBy[0]} goes back to your default voice.` : usedBy.length > 1 ? `${usedBy.length} blogs go back to your default voice.` : '',
    isDefault ? 'You’ll have no default voice until you pick one.' : '',
  ].filter(Boolean)

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>Remove {style.name}?</h2>
          <p className="dtext">
            {effects.length ? `${effects.join(' ')} ` : ''}Stories already written keep their words. This can’t be undone.
          </p>
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" data-autofocus onClick={() => !busy && close()}>
              Keep it
            </button>
            <button type="button" className="vbtn danger" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void remove(close)}>
              {busy ? 'Removing…' : 'Remove voice'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
