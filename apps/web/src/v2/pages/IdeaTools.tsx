import { useCallback, useId, useRef, useState } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { bulkIdeaAction } from '@/lib/api'
import { Icon } from '../icons'
import { errorText } from '../lib/errors'
import { Dialog } from '../shell/Dialog'
import { Popover } from '../shell/Popover'
import { useV2 } from '../shell/V2Context'

type Action = 'dismiss' | 'delete'

interface IdeaToolsProps {
  /** New ideas shown in the current scope. */
  count: number
  /** The blog in scope, or null for every blog. */
  publicationId: string | null
  /** Called with what was done once the server has done it. */
  onCleared: (action: Action) => void
}

/**
 * Clears out ideas in bulk for the blog in scope (or every blog): dismiss the
 * new and reviewed ones, or delete every idea, promoted and dismissed included.
 * Stories already started from an idea are kept either way.
 */
export function IdeaTools({ count, publicationId, onCleared }: IdeaToolsProps) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState<Action | null>(null)
  // Reported once the dialog has animated out: clearing removes this control (and the dialog with it).
  const cleared = useRef<Action | null>(null)
  const close = useCallback(() => setOpen(false), [])
  const pick = (action: Action) => {
    setOpen(false)
    setConfirming(action)
  }
  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="vbtn ghost sm ideatools"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        Clear ideas <Icon name="down" small />
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="Clear ideas">
          <button type="button" role="menuitem" onClick={() => pick('dismiss')}>
            <Icon name="x" small /> Dismiss ideas…
          </button>
          <button type="button" role="menuitem" className="danger" onClick={() => pick('delete')}>
            <Icon name="trash" small /> Delete all ideas…
          </button>
        </Popover>
      )}
      {confirming && (
        <ClearIdeasDialog
          action={confirming}
          count={count}
          publicationId={publicationId}
          onDone={(action) => (cleared.current = action)}
          onClose={() => {
            setConfirming(null)
            const done = cleared.current
            cleared.current = null
            if (done) onCleared(done)
            else anchor.current?.focus({ preventScroll: true })
          }}
        />
      )}
    </>
  )
}

function ClearIdeasDialog({
  action,
  count,
  publicationId,
  onDone,
  onClose,
}: {
  action: Action
  count: number
  publicationId: string | null
  onDone: (action: Action) => void
  onClose: () => void
}) {
  const { pubs, toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const blog = publicationId ? (pubs?.find((p) => p.id === publicationId)?.name ?? 'this blog') : null
  const where = blog ? `from ${blog}` : 'from all your blogs'

  const run = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const { affected } = await bulkIdeaAction(action, publicationId ?? undefined)
      AnalyticsManager.track(AnalyticsEvent.IdeasCleared, { publicationId: publicationId ?? '', action, count: affected })
      onDone(action)
      toast(`${affected} idea${affected === 1 ? '' : 's'} ${action === 'delete' ? 'deleted' : 'dismissed'}.`)
      close()
    } catch (err) {
      setError(errorText(err, 'Couldn’t clear the ideas. Try again.'))
      setBusy(false)
    }
  }

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>{action === 'delete' ? 'Delete all ideas?' : 'Dismiss ideas?'}</h2>
          <p className="dtext">
            {action === 'delete'
              ? `Every idea ${where} goes, including ones you dismissed or already started. Stories you started from them stay. This can’t be undone.`
              : `${count === 1 ? 'Your new idea leaves' : `Your ${count} new ideas leave`} your stories ${where}, with any you opened but didn’t start. Autopilot keeps finding new ones.`}
          </p>
          {error && (
            <p className="error-line" role="alert">
              {error}
            </p>
          )}
          <div className="dact">
            <button type="button" className="vbtn ghost" data-autofocus onClick={() => !busy && close()}>
              Cancel
            </button>
            <button
              type="button"
              className={`vbtn ${action === 'delete' ? 'danger' : 'solid'}`}
              aria-disabled={busy || undefined}
              aria-busy={busy || undefined}
              onClick={() => void run(close)}
            >
              {busy ? (action === 'delete' ? 'Deleting…' : 'Dismissing…') : action === 'delete' ? 'Delete all ideas' : 'Dismiss ideas'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
