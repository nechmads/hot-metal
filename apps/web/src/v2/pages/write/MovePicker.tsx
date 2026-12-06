import { useCallback, useRef, useState } from 'react'
import { updateSession } from '@/lib/api'
import type { Session } from '@/lib/types'
import { Icon } from '../../icons'
import { errorText } from '../../lib/errors'
import { Popover } from '../../shell/Popover'
import { BlogAvatar } from '../../shell/ScopeSwitcher'
import { useV2 } from '../../shell/V2Context'
import { useStartBlog } from '../blogs/useStartBlog'

/**
 * The blog tag above the title, which moves the story to another blog or to
 * none. The writer picks the new blog (and its voice) up on its next turn.
 */
export function MovePicker({ session, onMoved }: { session: Session; onMoved: (session: Session) => void }) {
  const { pubs, colorOf, toast } = useV2()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [moving, setMoving] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const startBlog = useStartBlog()
  const current = pubs?.find((p) => p.id === session.publicationId) ?? null

  const choose = async (publicationId: string | null) => {
    setOpen(false)
    anchor.current?.focus()
    if (publicationId === (session.publicationId ?? null)) return
    setMoving(true)
    try {
      const moved = await updateSession(session.id, { publicationId })
      onMoved({ ...session, ...moved })
      const to = pubs?.find((p) => p.id === publicationId)
      toast(
        !to
          ? 'Not on a blog now. Pick one when you publish.'
          : session.styleId || !to.styleId
            ? `Moved to ${to.name}.`
            : `Moved to ${to.name}. It now writes in that blog’s voice.`,
      )
    } catch (err) {
      toast(errorText(err, 'Couldn’t move the story. Try again.'), 'error')
    } finally {
      setMoving(false)
    }
  }

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`wherebtn${moving ? ' moving' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`This story is for ${current ? current.name : 'no blog'}. Change`}
        disabled={moving || pubs === null}
        onClick={() => setOpen((o) => !o)}
      >
        {current ? <i style={{ background: colorOf(current.id) }} /> : <i className="nb" />}
        {current ? current.name : 'No blog'}
        <Icon name="down" small />
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="This story is for">
          <div className="cap" aria-hidden="true">
            This story is for
          </div>
          <button type="button" role="menuitemradio" aria-checked={!current} onClick={() => choose(null)}>
            <span className="av blank">
              <Icon name="copy" small />
            </span>
            No blog
            {!current && (
              <span className="tk">
                <Icon name="check" small />
              </span>
            )}
          </button>
          {pubs?.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={current?.id === p.id}
              onClick={() => choose(p.id)}
            >
              <BlogAvatar pub={p} />
              {p.name}
              {current?.id === p.id && (
                <span className="tk">
                  <Icon name="check" small />
                </span>
              )}
            </button>
          ))}
          <div className="sep" role="separator" />
          <button type="button" role="menuitem" onClick={() => {
              // The menu closes first: left open, it would sit over the flow and hold
              // its keys. Focus goes back to its button, for the flow to return to.
              setOpen(false)
              anchor.current?.focus()
              startBlog({ story: session.id, move: true })
            }}
          >
            <span className="av blank">
              <Icon name="plus" small />
            </span>
            {pubs?.length ? 'New blog' : 'Start a blog'}
          </button>
        </Popover>
      )}
    </>
  )
}
