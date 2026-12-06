import { useCallback, useRef, useState } from 'react'
import type { PublicationConfig } from '@/lib/types'
import { Icon } from '../icons'
import { useStartBlog } from '../pages/blogs/useStartBlog'
import { Popover } from './Popover'
import { useV2 } from './V2Context'

export function BlogAvatar({ pub, small }: { pub: PublicationConfig; small?: boolean }) {
  const { colorOf } = useV2()
  return (
    <span className={`av${small ? ' sm' : ''}`} style={{ background: colorOf(pub.id) }} aria-hidden="true">
      {pub.name.trim().charAt(0).toUpperCase() || '·'}
    </span>
  )
}

export function AllBlogsAvatar({ pubs }: { pubs: PublicationConfig[] }) {
  const { colorOf } = useV2()
  return (
    <span className="av multi" aria-hidden="true">
      {pubs.slice(0, 4).map((p) => (
        <i key={p.id} style={{ background: colorOf(p.id) }} />
      ))}
    </span>
  )
}

function Tick({ on }: { on: boolean }) {
  return on ? (
    <span className="tk">
      <Icon name="check" small />
    </span>
  ) : null
}

/** "All blogs" or one blog. Everything on the page follows this choice. */
export function ScopeSwitcher() {
  const { pubs, scope, setScope, scopedPub } = useV2()
  const startBlog = useStartBlog()
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])

  if (pubs === null) return <span />
  if (pubs.length === 0) {
    return (
      <button type="button" className="switcher dashed" onClick={() => startBlog()}>
        <span className="av">
          <Icon name="plus" small />
        </span>
        Start a blog
      </button>
    )
  }

  const choose = (next: string) => {
    setOpen(false)
    anchor.current?.focus()
    if (next === 'new') startBlog()
    else setScope(next)
  }

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className="switcher"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {scopedPub ? <BlogAvatar pub={scopedPub} /> : <AllBlogsAvatar pubs={pubs} />}
        {scopedPub ? scopedPub.name : 'All blogs'}
        <span className="chev">
          <Icon name="down" small />
        </span>
      </button>
      {open && (
        <Popover anchorRef={anchor} onClose={close} label="Show">
          <button type="button" role="menuitemradio" aria-checked={scope === 'all'} onClick={() => choose('all')}>
            <AllBlogsAvatar pubs={pubs} />
            All blogs
            <Tick on={scope === 'all'} />
          </button>
          <div className="sep" role="separator" />
          {pubs.map((p) => (
            <button
              key={p.id}
              type="button"
              role="menuitemradio"
              aria-checked={scope === p.id}
              onClick={() => choose(p.id)}
            >
              <BlogAvatar pub={p} />
              {p.name}
              <Tick on={scope === p.id} />
            </button>
          ))}
          <div className="sep" role="separator" />
          <button type="button" role="menuitem" onClick={() => choose('new')}>
            <span className="av blank">
              <Icon name="plus" small />
            </span>
            New blog
          </button>
        </Popover>
      )}
    </>
  )
}
