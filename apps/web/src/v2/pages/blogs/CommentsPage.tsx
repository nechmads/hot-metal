import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { approveComment, deleteComment, fetchComments } from '@/lib/api'
import type { AdminComment, PublicationConfig } from '@/lib/types'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { stagger } from '../../lib/stagger'
import { relativeTime } from '../../lib/time'
import { postUrl } from '../../lib/blog-url'
import { destinations } from '../../paths'
import { ScopeSwitcher } from '../../shell/ScopeSwitcher'
import { Segmented } from '../../shell/Segmented'
import { useRefocus } from '../../shell/useRefocus'
import { useV2 } from '../../shell/V2Context'
import { commentsIn, type CommentShow } from './comments'
import { useBlogScope } from './useBlogScope'

function CommentCard({
  comment,
  pub,
  onApprove,
  onDelete,
}: {
  comment: AdminComment
  pub: PublicationConfig
  onApprove: () => Promise<void>
  onDelete: () => Promise<void>
}) {
  const [busy, setBusy] = useState<'approve' | 'delete' | null>(null)
  // Deleting asks once: the first tap turns the button into "Delete?".
  const [confirming, setConfirming] = useState(false)
  const run = async (what: 'approve' | 'delete', action: () => Promise<void>) => {
    if (busy) return
    setBusy(what)
    try {
      await action()
    } finally {
      setBusy(null)
    }
  }
  const waiting = comment.status === 'pending'
  return (
    <li className={`card ccard${waiting ? ' waiting' : ''}`} data-comment={comment.id}>
      <div className="chead">
        <b>{comment.authorName}</b>
        <small>
          on{' '}
          <a href={postUrl(pub, comment.postSlug)} target="_blank" rel="noreferrer">
            {comment.postSlug}
          </a>{' '}
          · {relativeTime(comment.createdAt)}
        </small>
        {waiting && <span className="vtag">Waiting</span>}
      </div>
      <p className="ctext">{comment.content}</p>
      {comment.authorEmail && <small className="cmail">{comment.authorEmail}</small>}
      <div className="lact">
        {waiting && (
          <button
            type="button"
            className="vbtn solid sm"
            aria-busy={busy === 'approve' || undefined}
            onClick={() => void run('approve', onApprove)}
          >
            <Icon name="check" small /> {busy === 'approve' ? 'Approving…' : 'Approve'}
          </button>
        )}
        <button
          type="button"
          className={`vbtn sm ${confirming ? 'danger' : 'ghost'}`}
          aria-busy={busy === 'delete' || undefined}
          onBlur={() => setConfirming(false)}
          onClick={() => {
            if (!confirming) setConfirming(true)
            else void run('delete', onDelete)
          }}
        >
          {busy === 'delete' ? 'Deleting…' : confirming ? 'Delete it?' : 'Delete'}
        </button>
      </div>
    </li>
  )
}

/** A blog's comments: approve the ones waiting, delete any. */
export function CommentsPage() {
  const { id = '' } = useParams()
  return <CommentsFor key={id} id={id} />
}

function CommentsFor({ id }: { id: string }) {
  const { pubs, pubsError, reloadPubs, toast } = useV2()
  const pub = pubs?.find((p) => p.id === id) ?? null
  useBlogScope(pub, destinations.comments)
  const [comments, setComments] = useState<AdminComment[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [show, setShow] = useState<CommentShow>('waiting')
  const chose = useRef(false)
  const list = useRef<HTMLUListElement>(null)
  // Focus moves after the list re-renders (a frame queued now can run first).
  const refocus = useRefocus()

  useEffect(() => {
    setError(false)
    let cancelled = false
    fetchComments(id).then(
      (c) => {
        if (cancelled) return
        setComments(c)
        // Start on what needs the writer; with nothing waiting, show everything.
        if (!chose.current && !c.some((x) => x.status === 'pending')) setShow('all')
      },
      () => !cancelled && setError(true),
    )
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  /** After a card leaves, focus moves to the next one (or the tabs). */
  const focusAfter = (commentId: string) => {
    const cards = [...(list.current?.querySelectorAll<HTMLElement>('[data-comment]') ?? [])]
    const at = cards.findIndex((c) => c.dataset.comment === commentId)
    const next = cards[at + 1] ?? cards[at - 1]
    refocus(() => (next?.isConnected ? next.querySelector<HTMLElement>('button') : document.querySelector<HTMLElement>('.cfilter [aria-selected=true]')))
  }

  const approve = (c: AdminComment) => async () => {
    try {
      const saved = await approveComment(c.id)
      if (show === 'waiting') focusAfter(c.id)
      // The card stays, but its Approve button goes: focus its Delete once it has re-rendered.
      else refocus(() => list.current?.querySelector<HTMLElement>(`[data-comment="${c.id}"] button`))
      setComments((cs) => cs?.map((x) => (x.id === c.id ? saved : x)) ?? cs)
      toast(`Approved ${c.authorName}’s comment.`)
    } catch (err) {
      toast(errorText(err, 'Couldn’t approve that comment. Try again.'), 'error')
    }
  }
  const remove = (c: AdminComment) => async () => {
    try {
      await deleteComment(c.id)
      focusAfter(c.id)
      setComments((cs) => cs?.filter((x) => x.id !== c.id) ?? cs)
      toast('Comment deleted.')
    } catch (err) {
      toast(errorText(err, 'Couldn’t delete that comment. Try again.'), 'error')
    }
  }

  if (!pub) {
    return (
      <>
        <div className="top">
          <ScopeSwitcher />
        </div>
        <div className="page enter">
          {pubsError ? (
            <div className="error-line">
              Couldn’t load your blogs.{' '}
              <button type="button" className="vbtn ghost sm" onClick={reloadPubs}>
                Try again
              </button>
            </div>
          ) : pubs === null ? null : (
            <div className="error-line">
              This blog isn’t in your account. <Link to={destinations.blogs()}>See your blogs</Link>
            </div>
          )}
        </div>
      </>
    )
  }

  const { shown, waiting, approved, all } = commentsIn(comments ?? [], show)

  return (
    <>
      <div className="top">
        <ScopeSwitcher />
      </div>
      <div className="page enter">
        <div className="narrow">
          <Link className="crumb st" style={stagger(0)} to={destinations.blog(pub.id)}>
            <Icon name="left" small />
            {pub.name}
          </Link>
          <div className="ph st" style={stagger(0)}>
            <div>
              <h1>Comments</h1>
              <p>
                {pub.commentsEnabled
                  ? pub.commentsModeration === 'pre-approve'
                    ? 'New comments wait for you before readers see them.'
                    : 'New comments show right away.'
                  : 'Comments are off for new readers.'}{' '}
                <Link className="linkbtn" to={destinations.blogSettings(pub.id)}>
                  Change
                </Link>
              </p>
            </div>
          </div>

          <div className="st cfilter" style={stagger(1)}>
            <Segmented
              label="Show"
              value={show}
              onChange={(v) => {
                chose.current = true
                setShow(v)
              }}
              options={[
                { value: 'waiting', label: 'Waiting', count: waiting },
                { value: 'approved', label: 'Approved', count: approved },
                { value: 'all', label: 'All', count: all },
              ]}
            />
          </div>

          <div className="st" style={stagger(2)}>
            {error ? (
              <div className="error-line">
                Couldn’t load the comments.{' '}
                <button type="button" className="vbtn ghost sm" onClick={() => setAttempt((n) => n + 1)}>
                  Try again
                </button>
              </div>
            ) : comments === null ? null : shown.length === 0 ? (
              <div className="empty-line">
                {show === 'waiting' ? 'Nothing waiting. You’re all caught up.' : show === 'approved' ? 'No approved comments yet.' : 'No comments yet.'}
              </div>
            ) : (
              <ul ref={list} className="clist">
                {shown.map((c) => (
                  <CommentCard key={c.id} comment={c} pub={pub} onApprove={approve(c)} onDelete={remove(c)} />
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
