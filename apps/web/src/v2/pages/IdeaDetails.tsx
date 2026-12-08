import { hostOf } from '@/lib/talk-activity'
import type { Idea } from '@/lib/types'

/** Autopilot writes the brief as plain text, usually two or three paragraphs. */
function paragraphs(text: string | null | undefined): string[] {
  return (text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

/**
 * What Autopilot found for an idea: its angle, the brief and the sources,
 * so the writer can judge it before choosing "Write this". Sources come from
 * the web, so only http(s) links are shown.
 */
export function IdeaDetails({ idea, id }: { idea: Idea; id: string }) {
  const angle = idea.angle?.trim()
  const brief = paragraphs(idea.summary)
  const sources = (idea.sources ?? []).flatMap((s) => {
    const host = s?.url ? hostOf(s.url) : null
    return host ? [{ url: s.url, host, title: s.title?.trim() || host }] : []
  })
  return (
    <div className="idetail" id={id}>
      {angle && <p className="angle">{angle}</p>}
      {brief.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {!angle && !brief.length && !sources.length && <p className="none">No notes came with this idea.</p>}
      {sources.length > 0 && (
        <div className="isrc">
          <h3>Sources</h3>
          <ul>
            {sources.map((s, i) => (
              <li key={`${i}:${s.url}`}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
                {s.title !== s.host && <span>{s.host}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
