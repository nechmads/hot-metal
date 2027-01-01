import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { LIMITS, type Brief, type Me, type ProfileInput } from '../../shared/contract'
import { api, messageOf } from '../lib/api'
import { detailsIn, EMAIL_FIELDS, QUESTIONS, recipientFields, senderFields, type Draft } from '../lib/draft'

/** Where the result goes. Asked once, then shown: a typo would send every later link to someone else. */
export function ContactField({ me, value, onChange }: { me: Me; value: string; onChange: (value: string) => void }) {
  const id = useId()
  const [changing, setChanging] = useState(false)
  if (me.contactEmail === null && me.owner) return null
  // What is typed is what is sent, so as long as there is any it has to be seen.
  if (me.contactEmail !== null && !changing && value === '') {
    const change = () => {
      onChange(me.contactEmail!)
      setChanging(true)
    }
    return (
      <p className="contact">
        The result goes to <b>{me.contactEmail}</b>{' '}
        <button type="button" onClick={change}>
          Change
        </button>
      </p>
    )
  }
  return (
    <div className="contact">
      <label htmlFor={id}>Where should we send the result?</label>
      <input id={id} type="email" name="email" autoComplete="email" autoFocus={changing} required maxLength={LIMITS.email} placeholder="you@company.com" value={value} onChange={(event) => onChange(event.target.value)} aria-describedby={`${id}-use`} />
      <small id={`${id}-use`}>We may also write to you about Hot Metal.</small>
    </div>
  )
}

/** Seen as it is typed, and heard once: the count in it changes with every key. */
export function TooLong({ text }: { text: string }) {
  return (
    <>
      {text !== '' && <p className="too-long">{text}</p>}
      <p className="sr-only" role="status">
        {text !== '' && 'This is longer than the reviewers can read.'}
      </p>
    </>
  )
}

/** The three questions that help the reviewers most. Without an email they are all there is to go by. */
export function Questions({ brief, onChange, required = false, onMore }: { brief: Brief; onChange: (brief: Brief) => void; required?: boolean; onMore: () => void }) {
  const { sender, recipient, preferences } = brief
  const details = detailsIn(brief)
  return (
    <div className="asks">
      <label>
        {QUESTIONS.offer}
        <textarea name="offer" rows={1} required={required} value={sender.offer} onChange={(event) => onChange({ ...brief, sender: { ...sender, offer: event.target.value } })} />
      </label>
      <label>
        {QUESTIONS.observations}
        <textarea name="observations" rows={1} value={recipient.observations} onChange={(event) => onChange({ ...brief, recipient: { ...recipient, observations: event.target.value } })} />
      </label>
      <label>
        {QUESTIONS.objective}
        <textarea name="objective" rows={1} value={preferences.objective} onChange={(event) => onChange({ ...brief, preferences: { ...preferences, objective: event.target.value } })} />
      </label>
      <button type="button" className="link" onClick={onMore}>
        {details === 0 ? 'Add names, tone and other details' : `Names, tone and other details (${details} added)`}
      </button>
    </div>
  )
}

/** The questions, folded away: an email alone is enough to start. */
export function Context(props: { brief: Brief; onChange: (brief: Brief) => void; onMore: () => void }) {
  const { sender, recipient, preferences } = props.brief
  const filled = [sender, recipient, preferences].some((part) => Object.values(part).some((value) => typeof value === 'string' && value !== ''))
  // Open when there is something in it, and from then on as the visitor leaves it.
  const [open, setOpen] = useState<boolean | null>(null)
  const box = useRef<HTMLDetailsElement>(null)
  // The visitor can have opened it before the script arrived.
  useEffect(() => {
    if (box.current?.open) setOpen(true)
  }, [])
  return (
    <details ref={box} className="context" open={open ?? filled} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Add context for better advice (optional)</summary>
      <Questions {...props} />
    </details>
  )
}

function Text({ label, hint, long, value, onChange }: { label: string; hint?: string; long?: boolean; value: string; onChange: (value: string) => void }) {
  const id = useId()
  const most = long ? LIMITS.longField : LIMITS.field
  const over = value.trim().length > most
  const props = { id, value, 'aria-invalid': over || undefined, 'aria-describedby': hint || over ? `${id}-hint` : undefined, onChange: (event: { target: { value: string } }) => onChange(event.target.value) }
  return (
    <div className={long ? 'text is-long' : 'text'}>
      <label htmlFor={id}>{label}</label>
      {long ? <textarea {...props} rows={3} /> : <input type="text" {...props} />}
      {over ? (
        <small id={`${id}-hint`} className="is-over">
          {value.trim().length.toLocaleString('en')} characters. The reviewers can read {most.toLocaleString('en')}.
        </small>
      ) : (
        hint && <small id={`${id}-hint`}>{hint}</small>
      )}
    </div>
  )
}

/** Everything else the reviewers can use. */
export function DetailsDialog({ draft, me, onChange, onSaved, onClose }: { draft: Draft; me: Me; onChange: (draft: Draft) => void; onSaved: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const { brief } = draft
  const { preferences } = brief
  const set = (key: string, value: unknown) => onChange({ ...draft, brief: { ...brief, preferences: { ...preferences, [key]: value } } })

  return (
    <dialog ref={dialog} className="card" aria-labelledby="card-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <form method="dialog">
        <h2 id="card-title">More details</h2>
        {(['sender', 'recipient'] as const).map((side) => (
          <section key={side}>
            <h3>{side === 'sender' ? 'You' : 'The person you’re writing to'}</h3>
            <People side={side} draft={draft} me={me} onChange={onChange} onSaved={onSaved} />
          </section>
        ))}
        <section>
          <h3>The email</h3>
          <div className="fields">
            <Text label={EMAIL_FIELDS.tone} value={preferences.tone} onChange={(value) => set('tone', value)} />
            <Text label={EMAIL_FIELDS.length} hint="For example: under 80 words." value={preferences.length} onChange={(value) => set('length', value)} />
            <Text label={EMAIL_FIELDS.language} value={preferences.language} onChange={(value) => set('language', value)} />
            <div className="text">
              <label htmlFor="touch">Is this the first email?</label>
              <select id="touch" value={preferences.touch} onChange={(event) => set('touch', event.target.value)}>
                <option value="">Not sure</option>
                <option value="first">Yes, the first</option>
                <option value="follow_up">No, a follow-up</option>
                <option value="reply">No, they wrote to me</option>
              </select>
            </div>
            <Text label={EMAIL_FIELDS.cta} value={preferences.cta} onChange={(value) => set('cta', value)} />
            <Text long label={EMAIL_FIELDS.instructions} value={preferences.instructions} onChange={(value) => set('instructions', value)} />
            <label className="check is-wide">
              <input type="checkbox" checked={preferences.wantVariant} onChange={(event) => set('wantVariant', event.target.checked)} />
              Write a second version to test against the first
            </label>
          </div>
        </section>
        <button className="primary">Done</button>
      </form>
    </dialog>
  )
}

function People({ side, draft, me, onChange, onSaved }: { side: 'sender' | 'recipient'; draft: Draft; me: Me; onChange: (draft: Draft) => void; onSaved: () => void }) {
  const data = draft.brief[side] as Record<string, string>
  const put = (next: Record<string, string>) => onChange({ ...draft, brief: { ...draft.brief, [side]: next } })
  const set = (key: string, value: string) => put({ ...data, [key]: value })
  // The form shows this one, behind the dialog: a saved profile fills it in, and never replaces what is there.
  const asked = side === 'sender' ? 'offer' : 'observations'
  const { first, more } = side === 'sender' ? senderFields : recipientFields
  const saved = me.profiles.filter((profile) => profile.kind === side)
  const [message, setMessage] = useState('')
  // Only how it starts: emptying the one field in it must not close it on the person typing.
  const [hasMore] = useState(() => more.some(({ key }) => data[key]))
  const label = [data.company, data.name].filter(Boolean).join(' · ')

  async function save() {
    try {
      await api.saveProfile({ kind: side, label: label.slice(0, LIMITS.profileLabel), data: draft.brief[side] } as ProfileInput)
      setMessage(`Saved as “${label}”.`)
      onSaved()
    } catch (error) {
      setMessage(messageOf(error))
    }
  }

  return (
    <>
      {saved.length > 0 && (
        <p className="saved">
          Use a saved one:
          {saved.map((profile) => (
            <button type="button" key={profile.id} onClick={() => put({ ...(profile.data as Record<string, string>), ...(data[asked] && { [asked]: data[asked] }) })}>
              {profile.label}
            </button>
          ))}
        </p>
      )}
      <div className="fields">
        {first.map(({ key, ...field }) => (
          <Text key={key} {...field} value={data[key] ?? ''} onChange={(value) => set(key, value)} />
        ))}
      </div>
      <details open={hasMore}>
        <summary>More about {side === 'sender' ? 'you' : 'them'}</summary>
        <div className="fields">
          {more.map(({ key, ...field }) => (
            <Text key={key} {...field} value={data[key] ?? ''} onChange={(value) => set(key, value)} />
          ))}
        </div>
      </details>
      <p className="save" role="status">
        <button type="button" className="quiet" disabled={label === ''} onClick={() => void save()}>
          Save for next time
        </button>
        {message || (label === '' ? 'Add a name or a company first.' : '')}
      </p>
    </>
  )
}

/** Sends a draft to the reviewers. */
export function useStart(onStarted: (token: string) => void) {
  const [state, setState] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' })
  async function start(draft: Draft, contactEmail: string, parent?: string) {
    if (state.busy) return
    setState({ busy: true, error: '' })
    try {
      const brief = draft.mode === 'write' ? { ...draft.brief, email: { subject: '', body: '' } } : draft.brief
      const { token } = await api.start({ ...draft, brief, ...(contactEmail ? { contactEmail } : {}), ...(parent ? { parent } : {}) })
      onStarted(token)
      setState({ busy: false, error: '' })
    } catch (error) {
      setState({ busy: false, error: messageOf(error) })
    }
  }
  return { ...state, start }
}

export const onSubmit = (action: () => void) => (event: FormEvent) => {
  event.preventDefault()
  action()
}
