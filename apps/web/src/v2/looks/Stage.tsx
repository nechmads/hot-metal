import { useEffect, useRef, useState } from 'react'
import { asLook, BlogMock, type LookId, type MockContent } from './BlogMock'

/** How long a look that's being replaced takes to fade out (matches the CSS). */
const LEAVE_MS = 520

/**
 * A browser window showing a blog in one look. Changing the look crossfades:
 * the old mock fades out while the new one settles in.
 */
export function BlogBrowser({ host, look, content }: { host: string; look: string | null | undefined; content: MockContent }) {
  return (
    <div className="browser">
      <div className="bbar" aria-hidden="true">
        <i />
        <i />
        <i />
        <span>{host}</span>
      </div>
      <Stage look={asLook(look)} content={content} />
    </div>
  )
}

function Stage({ look, content }: { look: LookId; content: MockContent }) {
  // Each layer keeps its key while it fades out, so the same element animates.
  const [layers, setLayers] = useState(() => [{ key: 0, look, leaving: false }])
  const seq = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const current = layers[layers.length - 1]
  useEffect(() => {
    if (current.look === look) return
    const key = ++seq.current
    setLayers((ls) => [...ls.map((l) => ({ ...l, leaving: true })), { key, look, leaving: false }])
    timers.current.push(window.setTimeout(() => setLayers((ls) => ls.filter((l) => l.key >= key)), LEAVE_MS))
  }, [look, current.look])

  return (
    <div className="stage">
      {layers.map((l) => (
        <BlogMock
          key={l.key}
          look={l.look}
          content={content}
          className={l.leaving ? 'leaving' : l.key > 0 ? 'coming' : undefined}
        />
      ))}
    </div>
  )
}
