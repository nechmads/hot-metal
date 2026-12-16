import { useId, useState } from 'react'
import { fetchWebhookSecret, rotateWebhookSecret } from '@/lib/api'
import { Icon } from '../../icons'
import { useCopy } from '../../lib/copy'
import { errorText } from '../../lib/errors'
import { Dialog } from '../../shell/Dialog'
import { useV2 } from '../../shell/V2Context'

/** How a receiver checks the signature, in the API docs. */
export const WEBHOOK_SECURITY_URL = 'https://docs.hotmetalapp.com/api/overview#webhook-security'

function RotateDialog({ onRotated, onClose }: { onRotated: (secret: string) => void; onClose: () => void }) {
  const { toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rotate = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      onRotated(await rotateWebhookSecret())
      toast('New secret made.')
      close()
    } catch (err) {
      setError(errorText(err, 'Couldn’t make a new secret. Try again.'))
      setBusy(false)
    }
  }
  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>Make a new webhook secret?</h2>
          <p className="dtext">
            Webhooks from now on are signed with the new secret. Anything still checking with the old one will reject
            them until you update it.
          </p>
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" data-autofocus onClick={() => !busy && close()}>
              Keep the current one
            </button>
            <button type="button" className="vbtn danger" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void rotate(close)}>
              {busy ? 'Making…' : 'Make a new secret'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}

/**
 * The account's webhook signing secret: hidden until asked for, then shown
 * with Copy; Rotate replaces it. Fetched only on demand, so opening Settings
 * never loads it.
 */
export function WebhookSecretCard() {
  const copy = useCopy()
  const [secret, setSecret] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [rotating, setRotating] = useState(false)

  const show = async () => {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      setSecret(await fetchWebhookSecret())
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card setcard">
      <div className="setrow">
        <div className="shead">
          <span className="grow">
            <b>Webhook signing secret</b>
            <small>
              Lets your app check that a webhook really came from Hot Metal.{' '}
              <a className="linkbtn" href={WEBHOOK_SECURITY_URL} target="_blank" rel="noreferrer">
                How to check <Icon name="ext" small />
              </a>
            </small>
          </span>
          {secret === null ? (
            <button type="button" className="vbtn ghost sm" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void show()}>
              {busy ? 'Loading…' : 'Show'}
            </button>
          ) : (
            <button type="button" className="vbtn ghost sm" onClick={() => setSecret(null)}>
              Hide
            </button>
          )}
          {/* Waits for Show: its answer, landing after a rotate, would put the old secret back. */}
          <button type="button" className="vbtn ghost sm" aria-disabled={busy || undefined} onClick={() => !busy && setRotating(true)}>
            Rotate
          </button>
        </div>
        {error && (
          <div className="error-line left" role="alert">
            Couldn’t load the secret.{' '}
            <button type="button" className="vbtn ghost sm" onClick={() => void show()}>
              Try again
            </button>
          </div>
        )}
        {secret !== null && (
          <div className="dns keyshow">
            <code>{secret}</code>
            <button type="button" className="vbtn solid sm" onClick={() => void copy(secret, 'Secret')}>
              <Icon name="copy" small /> Copy
            </button>
          </div>
        )}
      </div>
      {rotating && <RotateDialog onRotated={setSecret} onClose={() => setRotating(false)} />}
    </div>
  )
}
