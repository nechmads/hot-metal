import { useEffect, useState } from 'react'
import { api, messageOf, useMe } from '../lib/api'
import { useTitle } from '../lib/browser'
import { Room } from '../table/letter'
import { Footer, To } from './frame'

const MODE = { review: 'Reviewed', rewrite: 'Rewritten', write: 'Written' }

/** What this browser has put on the table before. */
export function Desk() {
  useTitle('Your emails')
  const { me, loaded, refresh } = useMe()
  const [error, setError] = useState('')
  const remove = (what: string, work: () => Promise<void>) => {
    if (window.confirm(`Delete ${what}? This can’t be undone.`)) void work().then(refresh, (reason) => setError(messageOf(reason)))
  }
  return (
    <>
      <Room warmth={0.35} me={me}>
        <div className="opening">
          <h1 tabIndex={-1}>Your emails</h1>
          <p>They’re kept with this browser. In another one, open a result from its link.</p>
          <p role="alert">{error}</p>
        </div>
        <ul className="slips">
          {me.sessions.map((session) => (
            <li key={session.token}>
              <To href={`/s/${session.token}`}>
                <strong>{session.status === 'working' ? '…' : (session.score ?? '–')}</strong>
                <b>{session.subject || (session.recipient ? `To ${session.recipient}` : 'A new email')}</b>
                <span>
                  {session.status === 'failed' ? 'Couldn’t finish' : MODE[session.mode]} {new Date(session.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}
                </span>
              </To>
              <button type="button" className="quiet" aria-label={`Delete ${session.subject || 'this email'}`} onClick={() => remove('this review and every version in it', () => api.deleteSession(session.token))}>
                Delete
              </button>
            </li>
          ))}
        </ul>
        {loaded && me.sessions.length === 0 && (
          <p className="slips">
            <To href="/" className="primary">
              Put your first email on the table
            </To>
          </p>
        )}
      </Room>
      {me.profiles.length > 0 && (
        <div className="below">
          <section className="profiles">
            <h2>Saved for next time</h2>
            <ul>
              {me.profiles.map((profile) => (
                <li key={profile.id}>
                  <b>{profile.label}</b>
                  <span>{profile.kind === 'sender' ? 'Who you are' : 'Who it’s for'}</span>
                  <button type="button" className="quiet" onClick={() => remove(`“${profile.label}”`, () => api.deleteProfile(profile.id))}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <Footer />
    </>
  )
}

/** /owner#key: lifts the daily limits for this browser and shows what runs cost. */
export function Owner() {
  const { me, refresh } = useMe()
  const [message, setMessage] = useState('One moment…')
  useEffect(() => {
    const key = window.location.hash.slice(1)
    // Not left in the address bar or the history.
    window.history.replaceState(null, '', '/owner')
    if (key === '') return setMessage('Open this page with your key after a # in the address.')
    void api.becomeOwner(key).then(
      () => {
        setMessage('This browser is yours: no daily limits, and every result shows what it cost.')
        refresh()
      },
      (error) => setMessage(messageOf(error)),
    )
  }, [])
  return (
    <Room warmth={0.35} me={me}>
      <div className="opening">
        <h1 tabIndex={-1}>Owner’s chair</h1>
        <p role="status">{message}</p>
        <To href="/" className="primary">
          To the table
        </To>
      </div>
    </Room>
  )
}
