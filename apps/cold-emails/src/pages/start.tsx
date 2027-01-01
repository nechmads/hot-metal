import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { LIMITS, type Me, type ProfileInput } from '../../shared/contract'
import { api, messageOf } from '../lib/api'
import { recipientFields, senderFields, type Draft } from '../lib/draft'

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

export type Card = 'recipient' | 'sender' | 'preferences'

const TITLES: Record<Card, string> = { recipient: 'Who it’s for', sender: 'Who you are', preferences: 'How you want it' }

export function CardTabs({ draft, onOpen }: { draft: Draft; onOpen: (card: Card) => void }) {
  const { sender, recipient, preferences } = draft.brief
  const says: Record<Card, string> = {
    recipient: [recipient.name, recipient.role, recipient.company].filter(Boolean).join(', ') || (recipient.observations ? 'Notes added' : 'Add who reads it'),
    sender: [sender.name, sender.company].filter(Boolean).join(', ') || (sender.offer ? 'Offer added' : 'Add your offer'),
    preferences: [preferences.objective, preferences.cta, preferences.tone].filter(Boolean).join(', ') || (preferences.instructions ? 'Notes added' : 'Add a goal or tone'),
  }
  return (
    <div className="cards">
      {(Object.keys(TITLES) as Card[]).map((card) => (
        <button type="button" key={card} onClick={() => onOpen(card)}>
          <b>{TITLES[card]}</b>
          <span>{says[card]}</span>
        </button>
      ))}
    </div>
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

/** One of the three index cards, pulled out from under the letter. */
export function CardDialog({ card, draft, me, onChange, onSaved, onClose }: { card: Card; draft: Draft; me: Me; onChange: (draft: Draft) => void; onSaved: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const { brief } = draft
  const set = (part: Card, key: string, value: unknown) => onChange({ ...draft, brief: { ...brief, [part]: { ...brief[part], [key]: value } } })

  return (
    <dialog ref={dialog} className="card" aria-labelledby="card-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <form method="dialog">
        <h2 id="card-title">{TITLES[card]}</h2>
        {card === 'preferences' ? (
          <div className="fields">
            <Text label="What should happen next?" hint="A reply, an intro, a yes to one question." value={brief.preferences.objective} onChange={(value) => set(card, 'objective', value)} />
            <Text label="What you ask them to do" value={brief.preferences.cta} onChange={(value) => set(card, 'cta', value)} />
            <Text label="Tone" value={brief.preferences.tone} onChange={(value) => set(card, 'tone', value)} />
            <Text label="Length" hint="For example: under 80 words." value={brief.preferences.length} onChange={(value) => set(card, 'length', value)} />
            <Text label="Language" value={brief.preferences.language} onChange={(value) => set(card, 'language', value)} />
            <div className="text">
              <label htmlFor="touch">Is this the first email?</label>
              <select id="touch" value={brief.preferences.touch} onChange={(event) => set(card, 'touch', event.target.value)}>
                <option value="">Not sure</option>
                <option value="first">Yes, the first</option>
                <option value="follow_up">No, a follow-up</option>
                <option value="reply">No, they wrote to me</option>
              </select>
            </div>
            <Text long label="Anything else they should know" value={brief.preferences.instructions} onChange={(value) => set(card, 'instructions', value)} />
            {draft.mode !== 'review' && (
              <label className="check is-wide">
                <input type="checkbox" checked={brief.preferences.wantVariant} onChange={(event) => set(card, 'wantVariant', event.target.checked)} />
                Write a second version to test against the first
              </label>
            )}
          </div>
        ) : (
          <People key={card} card={card} draft={draft} me={me} onChange={onChange} onSaved={onSaved} set={(key, value) => set(card, key, value)} />
        )}
        <button className="primary">Done</button>
      </form>
    </dialog>
  )
}

function People({ card, draft, me, onChange, onSaved, set }: { card: 'sender' | 'recipient'; draft: Draft; me: Me; onChange: (draft: Draft) => void; onSaved: () => void; set: (key: string, value: string) => void }) {
  const data = draft.brief[card] as Record<string, string>
  const { first, more } = card === 'sender' ? senderFields : recipientFields
  const saved = me.profiles.filter((profile) => profile.kind === card)
  const [message, setMessage] = useState('')
  // Only how it starts: emptying the one field in it must not close it on the person typing.
  const [hasMore] = useState(() => more.some(({ key }) => data[key]))
  const label = [data.company, data.name].filter(Boolean).join(' · ')

  async function save() {
    try {
      await api.saveProfile({ kind: card, label: label.slice(0, LIMITS.profileLabel), data: draft.brief[card] } as ProfileInput)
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
            <button type="button" key={profile.id} onClick={() => onChange({ ...draft, brief: { ...draft.brief, [card]: profile.data } })}>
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
        <summary>More about {card === 'sender' ? 'you' : 'them'}</summary>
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

/** Sends a draft to the table. */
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
