import { useEffect, useRef, useState } from 'react'
import { AnalyticsEvent, AnalyticsManager } from '@hotmetal/analytics'
import { Icon, type IconName } from '../../icons'
import { threadText, toHtml, toLinkedIn, toMarkdown, toXThread } from '../../lib/export'
import { useV2 } from '../../shell/V2Context'

type Format = 'md' | 'html' | 'linkedin' | 'x'

const TILES: { format: Format; icon: IconName; label: string; copied: string }[] = [
  { format: 'md', icon: 'md', label: 'Markdown', copied: 'Markdown copied.' },
  { format: 'html', icon: 'code', label: 'HTML', copied: 'HTML copied. It pastes as formatted text, or as code in a code editor.' },
  { format: 'linkedin', icon: 'linkedin', label: 'LinkedIn post', copied: 'LinkedIn post copied.' },
  { format: 'x', icon: 'thread', label: 'X thread', copied: 'X thread copied. Paste one post at a time.' },
]

/** Put text on the clipboard; with `html`, rich editors get the formatting. */
async function copy(text: string, html?: string) {
  if (html && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ])
      return
    } catch {
      // Some browsers refuse rich items; plain text still helps.
    }
  }
  await navigator.clipboard.writeText(text)
}

interface ExportTilesProps {
  title: string
  /** The draft's Markdown; null while it loads. */
  body: string | null
  /** The live post, once there is one: LinkedIn and X copies link to it. */
  url?: string
  /** The draft version being copied (for analytics). */
  version: number
}

/** "Or take it elsewhere": the story copied out in four formats. */
export function ExportTiles({ title, body, url, version }: ExportTilesProps) {
  const { toast } = useV2()
  const [done, setDone] = useState<Format | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const run = async (format: Format, copied: string) => {
    if (body === null) return
    try {
      if (format === 'md') await copy(toMarkdown(title, body))
      else if (format === 'html') {
        const html = toHtml(title, body)
        await copy(html, html)
      } else if (format === 'linkedin') await copy(toLinkedIn(title, body, url))
      else await copy(threadText(toXThread(title, body, url)))
      AnalyticsManager.track(AnalyticsEvent.DraftCopied, { draftVersion: version, format })
      setDone(format)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setDone(null), 1800)
      toast(copied)
    } catch {
      toast('Couldn’t copy. Your browser didn’t allow it.', 'error')
    }
  }

  return (
    <>
      <div className="or">or take it elsewhere</div>
      <div className="tiles">
        {TILES.map((t) => (
          <button
            key={t.format}
            type="button"
            className={`tile${done === t.format ? ' ok' : ''}`}
            disabled={body === null}
            aria-label={`Copy as ${t.label}`}
            onClick={() => void run(t.format, t.copied)}
          >
            <Icon name={done === t.format ? 'check' : t.icon} />
            <span aria-hidden="true">{done === t.format ? 'Copied' : t.label}</span>
          </button>
        ))}
      </div>
      {/* The toast sits outside the dialog, where a screen reader may not hear it. */}
      <p className="sr" role="status">
        {done ? TILES.find((t) => t.format === done)?.copied : ''}
      </p>
    </>
  )
}
