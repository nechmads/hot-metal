import { BlogMock, type MockContent } from './BlogMock'

const FAN = ['horizon', 'press-machine', 'poster'] as const

/** Three looks fanned out like cards; they spread when their row is hovered. */
export function LookFan({ content }: { content: MockContent }) {
  return (
    <span className="fan" aria-hidden="true">
      {FAN.map((look) => (
        <span key={look}>
          <BlogMock look={look} content={content} />
        </span>
      ))}
    </span>
  )
}
