import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from '../../icons'
import { hasFeedback } from './feedback'
import type { FeedbackState } from './useFeedback'

interface FeedbackTrayProps {
  feedback: FeedbackState
  /** The version on screen: a first note on the whole draft is for this one. */
  version: number
  /** The writing partner is replying, so a message can't go yet. */
  busy: boolean
  onSend: () => void
  /** Leaves feedback mode (the notes are kept). */
  onLeave: () => void
}

/**
 * Feedback mode's bar under the draft: the notes so far, a note on the whole
 * draft, and Send. It floats at the bottom of the draft while it scrolls.
 */
export function FeedbackTray({ feedback, version, busy, onSend, onLeave }: FeedbackTrayProps) {
  const { notes, batch, missing, openId, setOpenId, remove, setGeneral, clear } = feedback
  const [folded, setFolded] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const general = useRef<HTMLTextAreaElement>(null)
  const ready = hasFeedback(batch)
  const count = notes.length
  const generalText = batch?.general ?? ''
  // The whole-draft box stays a small link until it's used, so it doesn't
  // look like the place to type a note on selected text.
  const [writing, setWriting] = useState(false)
  const showGeneral = writing || !!generalText.trim()

  const fit = () => {
    const el = general.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }
  useLayoutEffect(fit, [folded, showGeneral])
  const addLink = useRef<HTMLButtonElement>(null)
  /** Escape folded the empty box: focus goes back to the link that opened it. */
  const refocusLink = useRef(false)
  useEffect(() => {
    // The tray is pinned over the draft: focusing it mustn't scroll the draft.
    if (writing) general.current?.focus({ preventScroll: true })
    else if (refocusLink.current) addLink.current?.focus({ preventScroll: true })
    refocusLink.current = false
  }, [writing])

  // "Discard" asks once more; the question goes away after a few seconds.
  useEffect(() => {
    if (!confirmDiscard) return
    const t = window.setTimeout(() => setConfirmDiscard(false), 4000)
    return () => window.clearTimeout(t)
  }, [confirmDiscard])

  return (
    <section className={`fbtray${folded ? ' folded' : ''}`} aria-label="Feedback">
      <div className="fbhead">
        <button
          type="button"
          className="fbfold"
          aria-expanded={!folded}
          onClick={() => setFolded((f) => !f)}
          title={folded ? 'Show notes' : 'Hide notes'}
        >
          <Icon name="comment" small />
          <b>Feedback</b>
          {count > 0 && <span className="fbcount">{count}</span>}
          <Icon name="down" small className="chev" />
        </button>
        <span className="grow" />
        <button type="button" className="ib" aria-label="Leave feedback mode" title="Leave feedback mode (notes are kept)" onClick={onLeave}>
          <Icon name="x" small />
        </button>
      </div>
      {!folded && (
        <div className="fbmain">
          {count === 0 ? (
            <p className="fbhint">
              <Icon name="pen" small /> Select text in the draft to add feedback on specific sections
            </p>
          ) : (
            <ol className="fblist">
              {notes.map((n, i) => {
                const gone = missing.includes(n.id)
                return (
                  <li key={n.id} className={`${gone ? 'gone' : ''}${n.id === openId ? ' on' : ''}`}>
                    <button
                      type="button"
                      className="fbrow"
                      disabled={gone}
                      title={gone ? 'This passage changed in the draft. The note still goes with your feedback.' : undefined}
                      onClick={() => setOpenId(n.id)}
                    >
                      <span className="num">{i + 1}</span>
                      <span className="txt">
                        <span className="q">{n.excerpt}</span>
                        <span className="t">{n.text}</span>
                        {gone && <span className="tag">Text changed</span>}
                      </span>
                    </button>
                    <button type="button" className="ib" aria-label={`Remove note ${i + 1}`} title="Remove" onClick={() => remove(n.id)}>
                      <Icon name="x" small />
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
          {showGeneral ? (
            <>
              <label className="sr" htmlFor="v2-fb-general">
                A note on the whole draft
              </label>
              <textarea
                id="v2-fb-general"
                ref={general}
                className="fbgen"
                rows={1}
                placeholder="A note on the whole draft…"
                value={generalText}
                onChange={(e) => {
                  setGeneral(batch?.version ?? version, e.target.value)
                  fit()
                }}
                // While it has focus it stays, even when its text is deleted.
                onFocus={() => setWriting(true)}
                onBlur={() => setWriting(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && !generalText.trim()) {
                    e.preventDefault()
                    refocusLink.current = true
                    setWriting(false)
                  }
                }}
              />
            </>
          ) : (
            <button type="button" ref={addLink} className="fbaddgen" onClick={() => setWriting(true)}>
              <Icon name="plus" small /> Note on the whole draft
            </button>
          )}
        </div>
      )}
      <div className="fbfoot">
        {(count > 0 || !!batch?.general.trim()) &&
          (confirmDiscard ? (
            <button
              type="button"
              className="vbtn ghost sm danger-text"
              onClick={() => {
                clear()
                setConfirmDiscard(false)
              }}
            >
              Discard all?
            </button>
          ) : (
            <button type="button" className="vbtn ghost sm" onClick={() => setConfirmDiscard(true)}>
              Discard
            </button>
          ))}
        <span className="grow" />
        {busy && ready && <span className="fbwait">Your partner is replying…</span>}
        <button
          type="button"
          className="vbtn amber sm"
          aria-disabled={!ready || busy || undefined}
          onClick={() => ready && !busy && onSend()}
        >
          Send feedback <Icon name="up" small />
        </button>
      </div>
    </section>
  )
}
