import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createApiKey, fetchApiKeys, revokeApiKey, type ApiKeyCreateResult, type ApiKeyInfo } from '@/lib/api'
import { Icon } from '../../icons'
import { useCopy } from '../../lib/copy'
import { errorText } from '../../lib/errors'
import { relativeTime } from '../../lib/time'
import { Dialog } from '../../shell/Dialog'
import { useRefocus } from '../../shell/useRefocus'
import { useV2 } from '../../shell/V2Context'

/** The server keeps at most this many keys per account. */
export const MAX_API_KEYS = 10
const LABEL_MAX = 100

/** Names a new key, then shows it once. */
function CreateDialog({ onCreated, onClose }: { onCreated: (key: ApiKeyInfo) => void; onClose: () => void }) {
  const heading = useId()
  const labelId = useId()
  const copy = useCopy()
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<ApiKeyCreateResult | null>(null)
  const done = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (made) done.current?.focus({ preventScroll: true })
  }, [made])

  const create = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const key = await createApiKey(label.trim() || undefined)
      setMade(key)
      onCreated({ id: key.id, label: key.label, lastFour: key.lastFour, lastUsedAt: key.lastUsedAt, createdAt: key.createdAt })
    } catch (err) {
      setError(errorText(err, 'Couldn’t create a key. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy && !made}>
      {(close) =>
        made ? (
          <>
            <h2 id={heading}>Copy your key</h2>
            <p className="dtext">This is the only time it shows. Keep it somewhere safe, like a password manager.</p>
            <div className="dns keyshow">
              <code>{made.rawToken}</code>
              <button type="button" className="vbtn solid sm" onClick={() => void copy(made.rawToken, 'Key')}>
                <Icon name="copy" small /> Copy
              </button>
            </div>
            <div className="dact">
              <button ref={done} type="button" className="vbtn ghost" onClick={close}>
                Done
              </button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void create()
            }}
          >
            <h2 id={heading}>New API key</h2>
            <p className="dtext">A key lets a script or another app use your account. Name it after what will use it.</p>
            <label className="dlabel" htmlFor={labelId}>
              Name <span className="faint">(optional)</span>
            </label>
            <input
              id={labelId}
              className="tf"
              value={label}
              maxLength={LABEL_MAX}
              placeholder="My publishing script"
              autoComplete="off"
              onChange={(e) => setLabel(e.target.value)}
              data-autofocus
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
              <button type="submit" className="vbtn solid" aria-disabled={busy || undefined} aria-busy={busy || undefined}>
                {busy ? 'Creating…' : 'Create key'}
              </button>
            </div>
          </form>
        )
      }
    </Dialog>
  )
}

function RevokeDialog({ apiKey, onRevoked, onClose }: { apiKey: ApiKeyInfo; onRevoked: () => void; onClose: () => void }) {
  const { toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = apiKey.label || `the key ending ${apiKey.lastFour}`
  const revoke = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await revokeApiKey(apiKey.id)
      toast('Key revoked.')
      onRevoked()
      close()
    } catch (err) {
      setError(errorText(err, 'Couldn’t revoke the key. Try again.'))
      setBusy(false)
    }
  }
  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>Revoke {name}?</h2>
          <p className="dtext">Anything using it stops working right away. This can’t be undone.</p>
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" data-autofocus onClick={() => !busy && close()}>
              Keep it
            </button>
            <button type="button" className="vbtn danger" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void revoke(close)}>
              {busy ? 'Revoking…' : 'Revoke key'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}

/** Keys for scripts and other apps: list, create (shown once), revoke. */
export function ApiKeysCard() {
  const [keys, setKeys] = useState<ApiKeyInfo[] | null>(null)
  const [error, setError] = useState(false)
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<ApiKeyInfo | null>(null)
  const card = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    setError(false)
    let cancelled = false
    fetchApiKeys().then(
      (k) => !cancelled && setKeys(k),
      () => !cancelled && setError(true),
    )
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(load, [load])

  const full = (keys?.length ?? 0) >= MAX_API_KEYS
  const refocus = useRefocus()
  // The key whose button takes focus after a revoke, picked while the revoked row still exists.
  const after = useRef<string | null>(null)

  return (
    <div ref={card} className="card setcard">
      {error ? (
        <div className="setrow">
          <div className="error-line">
            Couldn’t load your keys.{' '}
            <button type="button" className="vbtn ghost sm" onClick={load}>
              Try again
            </button>
          </div>
        </div>
      ) : keys === null ? (
        <div className="setrow">
          <small className="faint">…</small>
        </div>
      ) : (
        <>
          {keys.length === 0 && (
            <div className="setrow">
              <small className="faint">No keys yet.</small>
            </div>
          )}
          {keys.map((k) => (
            <div key={k.id} className="setrow" data-key={k.id}>
              <div className="shead">
                <span className="grow">
                  <b>{k.label || 'Untitled key'}</b>
                  <small>
                    <code>hm_••••{k.lastFour}</code> · {k.lastUsedAt ? `Used ${relativeTime(k.lastUsedAt)}` : 'Never used'}
                  </small>
                </span>
                <button type="button" className="vbtn ghost sm" aria-label={`Revoke ${k.label || `key ending ${k.lastFour}`}`} onClick={() => setRevoking(k)}>
                  Revoke
                </button>
              </div>
            </div>
          ))}
          <div className="setrow">
            <div className="shead">
              <span className="grow">{full && <small>You have {MAX_API_KEYS} keys, the most there can be. Revoke one to make another.</small>}</span>
              <button type="button" className="vbtn sm" aria-disabled={full || undefined} onClick={() => !full && setCreating(true)}>
                <Icon name="plus" small /> New key
              </button>
            </div>
          </div>
        </>
      )}
      {creating && <CreateDialog onCreated={(k) => setKeys((ks) => [k, ...(ks ?? [])])} onClose={() => setCreating(false)} />}
      {revoking && (
        <RevokeDialog
          key={revoking.id}
          apiKey={revoking}
          onRevoked={() => {
            const i = keys?.findIndex((k) => k.id === revoking.id) ?? -1
            after.current = (keys?.[i + 1] ?? keys?.[i - 1])?.id ?? null
            setKeys((ks) => ks?.filter((k) => k.id !== revoking.id) ?? ks)
          }}
          onClose={() => {
            const next = after.current
            after.current = null
            setRevoking(null)
            // Its button is gone: the next key's (or the one before), else New key.
            refocus(
              () =>
                (next ? card.current?.querySelector<HTMLElement>(`[data-key="${next}"] button`) : null) ??
                card.current?.querySelector<HTMLElement>('button'),
            )
          }}
        />
      )}
    </div>
  )
}
