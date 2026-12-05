import type { AdminComment } from '@/lib/types'

export type CommentShow = 'waiting' | 'approved' | 'all'

/** The comments to show (newest first), and how many each filter has. Deleted ones never show. */
export function commentsIn(comments: readonly AdminComment[], show: CommentShow) {
  const live = comments.filter((c) => c.status !== 'deleted').sort((a, b) => b.createdAt - a.createdAt)
  const waiting = live.filter((c) => c.status === 'pending')
  const approved = live.filter((c) => c.status === 'approved')
  return {
    shown: show === 'waiting' ? waiting : show === 'approved' ? approved : live,
    waiting: waiting.length,
    approved: approved.length,
    all: live.length,
  }
}
