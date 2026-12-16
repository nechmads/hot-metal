import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { IS_CLIENT } from '../hooks'
import { ArrowUp, Mic } from '../icons'

/** The box's limit, as in the prototype. Well under the pending idea's own cap. */
const IDEA_MAX_LENGTH = 140

type IdeaBoxProps = {
  /** Distinguishes the hero box from the closing one (element ids). */
  idSuffix?: '' | '2'
  formId: string
  className?: string
  style?: CSSProperties
  /** Every way in (send, Enter, Talk) hands over the trimmed idea and the field, for focus return. */
  onGo: (idea: string, field: HTMLTextAreaElement | null) => void
}

/**
 * "What will you write about?": the one quiet box. It does not start a story
 * itself; it carries the idea into sign-up (or straight to the dashboard).
 */
export function IdeaBox({ idSuffix = '', formId, className, style, onGo }: IdeaBoxProps) {
  const fieldId = `idea${idSuffix}`
  // The client mounts with createRoot (no hydration), which replaces the
  // pre-rendered page. Someone may already have typed into the pre-rendered
  // box; the first render still sees that DOM, so carry the text and focus over.
  const [carried] = useState(() => {
    const old = IS_CLIENT ? (document.getElementById(fieldId) as HTMLTextAreaElement | null) : null
    return { text: old?.value ?? '', focused: !!old && document.activeElement === old }
  })
  const [text, setText] = useState(carried.text)
  const fieldRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (carried.focused) fieldRef.current?.focus({ preventScroll: true })
  }, [carried])

  const go = () => onGo(text.trim(), fieldRef.current)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    go()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      go()
    }
  }

  return (
    <form className={['box', className].filter(Boolean).join(' ')} style={style} id={formId} noValidate autoComplete="off" onSubmit={onSubmit}>
      <label htmlFor={fieldId} className="sr">What do you want to write about?</label>
      <textarea
        ref={fieldRef}
        id={fieldId}
        className="ph-no-capture"
        rows={2}
        maxLength={IDEA_MAX_LENGTH}
        placeholder="What will you write about?"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="box-foot">
        <div className="box-btns">
          <button type="button" className="talk-btn" id={`talkBtn${idSuffix}`} aria-label="Talk it through out loud" onClick={go}>
            <Mic /><span>Talk</span>
          </button>
          {/* Pre-rendered, a submit would GET "/?" and reload before JS arrives; it only submits once mounted. */}
          <button type={IS_CLIENT ? 'submit' : 'button'} className="send" id={`sendBtn${idSuffix}`} aria-label="Start this story">
            <ArrowUp />
          </button>
        </div>
      </div>
    </form>
  )
}
