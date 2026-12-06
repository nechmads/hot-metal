import { useCallback, useEffect, useState } from 'react'
import { useUser } from '@clerk/react'
import { fetchNotificationPreferences, updateNotificationPreferences, type NotificationPreferences } from '@/lib/api'
import { errorText } from '../../lib/errors'
import { SwitchRow } from '../../shell/SwitchRow'
import { useV2 } from '../../shell/V2Context'

type Key = keyof NotificationPreferences

const EMAILS: { key: Key; label: string; hint: string }[] = [
  { key: 'newIdeas', label: 'New ideas', hint: 'When Autopilot finds ideas for one of your blogs' },
  { key: 'draftReady', label: 'A draft is ready', hint: 'When Autopilot has a draft for you to look over' },
  { key: 'postPublished', label: 'A post went live', hint: 'When Autopilot publishes a post on its own' },
  { key: 'newComment', label: 'New comments', hint: 'When a reader comments on one of your blogs' },
]

/** Which emails Hot Metal sends. Each switch saves on its own. */
export function EmailsCard() {
  const { toast } = useV2()
  const { user } = useUser()
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null)
  const [error, setError] = useState(false)
  // A switch waits for its own save before it can change again.
  const [busy, setBusy] = useState<ReadonlySet<Key>>(new Set())

  const load = useCallback(() => {
    setError(false)
    let cancelled = false
    fetchNotificationPreferences().then(
      (p) => !cancelled && setPrefs(p),
      () => !cancelled && setError(true),
    )
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(load, [load])

  const toggle = async (key: Key) => {
    if (!prefs || busy.has(key)) return
    const value = !prefs[key]
    setPrefs((p) => (p ? { ...p, [key]: value } : p))
    setBusy((b) => new Set(b).add(key))
    try {
      // Only this switch is taken from the answer: another one may be saving too.
      const saved = await updateNotificationPreferences({ [key]: value })
      setPrefs((p) => (p ? { ...p, [key]: saved[key] } : p))
    } catch (err) {
      setPrefs((p) => (p ? { ...p, [key]: !value } : p))
      toast(errorText(err, 'Couldn’t save that. Try again.'), 'error')
    } finally {
      setBusy((b) => {
        const next = new Set(b)
        next.delete(key)
        return next
      })
    }
  }

  const email = user?.primaryEmailAddress?.emailAddress
  return (
    <>
      {email && <p className="vnote setnote">Emails go to {email}.</p>}
      <div className="card setcard">
        {error ? (
          <div className="setrow">
            <div className="error-line">
              Couldn’t load your email settings.{' '}
              <button type="button" className="vbtn ghost sm" onClick={load}>
                Try again
              </button>
            </div>
          </div>
        ) : !prefs ? (
          <div className="setrow">
            <small className="faint">…</small>
          </div>
        ) : (
          EMAILS.map((e) => (
            <SwitchRow
              key={e.key}
              label={e.label}
              hint={e.hint}
              on={prefs[e.key]}
              busy={busy.has(e.key)}
              onToggle={() => void toggle(e.key)}
            />
          ))
        )}
      </div>
    </>
  )
}
