import { useId, useState } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { updateSession } from '@/lib/api'
import type { Session } from '@/lib/types'
import { errorText } from '../../lib/errors'
import { Dialog } from '../../shell/Dialog'
import { useV2 } from '../../shell/V2Context'

interface DeleteStoryDialogProps {
  session: Session
  /** Called once the story is gone, before the dialog animates out. */
  onDeleted: () => void
  onClose: () => void
}

/**
 * Asks before deleting a story. Deleting archives it, as classic does: it
 * leaves every list, and a post that's already live stays on the blog.
 */
export function DeleteStoryDialog({ session, onDeleted, onClose }: DeleteStoryDialogProps) {
  const { pubs, toast } = useV2()
  const heading = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const title = session.title?.trim()
  const live = !!session.cmsPostId
  const blog = pubs?.find((p) => p.id === session.publicationId)?.name

  const remove = async (close: () => void) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await updateSession(session.id, { status: 'archived' })
      AnalyticsManager.track(AnalyticsEvent.SessionDeleted)
      toast('Story deleted.')
      onDeleted()
      close()
    } catch (err) {
      setError(errorText(err, 'Couldn’t delete the story. Try again.'))
      setBusy(false)
    }
  }

  return (
    <Dialog labelledBy={heading} onClose={onClose} dismissable={!busy}>
      {(close) => (
        <>
          <h2 id={heading}>{title ? `Delete “${title}”?` : 'Delete this story?'}</h2>
          <p className="dtext">
            {live
              ? `It leaves your stories, with its drafts and conversation. The post stays live on ${blog ?? 'your blog'}.`
              : 'Its drafts and conversation go with it. You can’t get it back.'}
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
              {busy ? 'Deleting…' : 'Delete story'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
