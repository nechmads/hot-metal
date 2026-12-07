import { PUBLICATION_TEMPLATES } from '@hotmetal/content-core'

/**
 * The eight blog looks, drawn as small CSS sketches of the real templates
 * (`apps/publications-web/src/templates/*`). One structure per look, sized in
 * container units, so the same markup works as a thumbnail and as the large
 * preview. Ported from the Calm prototype.
 */

/** Picker order: the most distinctive looks first. */
const ORDER = ['press-machine', 'horizon', 'cover-stock', 'poster', 'one-signal', 'editorial', 'bold', 'starter'] as const
export type LookId = (typeof ORDER)[number]

const NAMES = new Map<string, string>(PUBLICATION_TEMPLATES.map((t) => [t.id, t.name]))
export const LOOKS: { id: LookId; name: string }[] = ORDER.map((id) => ({ id, name: NAMES.get(id) ?? id }))

export const lookName = (id: string) => NAMES.get(id) ?? 'Starter'
/** A stored template id this preview can draw; anything else draws as Starter. */
export const asLook = (id: string | null | undefined): LookId =>
  (ORDER as readonly string[]).includes(id ?? '') ? (id as LookId) : 'starter'

/** Stand-ins until the blog has stories of its own. */
export const PLACEHOLDER_TITLES = ['Your first story goes here', 'Your second story', 'And the one after that']
export const PLACEHOLDER_TAGLINE = 'A sentence about what you write'

export interface MockContent {
  name: string
  tagline: string
  /** Newest first; padded with placeholders. */
  titles: string[]
}

const WIDTHS = [100, 94, 97, 72, 90, 64]
function Bars({ n }: { n: number }) {
  return (
    <span className="bars">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ width: `${WIDTHS[i % WIDTHS.length]}%` }} />
      ))}
    </span>
  )
}

function Body({ look, d }: { look: LookId; d: MockContent }) {
  const n = <span className="b-name">{d.name}</span>
  const tg = <span className="b-tag">{d.tagline}</span>
  const [t0, t1, t2] = [...d.titles, ...PLACEHOLDER_TITLES]
  switch (look) {
    case 'starter':
      return (
        <>
          <div className="hd">
            {n}
            <span>Archive · About</span>
          </div>
          <p className="hero clamp">{tg}</p>
          <ul>
            <li>
              <b>{t0}</b>
              <span>Sep 2</span>
            </li>
            <li>
              <b>{t1}</b>
              <span>Aug 14</span>
            </li>
            <li>
              <b>{t2}</b>
              <span>Jul 30</span>
            </li>
          </ul>
        </>
      )
    case 'editorial':
      return (
        <>
          <div className="mast">{n}</div>
          <div className="tg">{tg}</div>
          <div className="rl" />
          <div className="cols">
            <div>
              <h5 className="clamp">{t0}</h5>
              <Bars n={4} />
            </div>
            <div>
              <h6 className="clamp">{t1}</h6>
              <Bars n={5} />
            </div>
            <div>
              <h6 className="clamp">{t2}</h6>
              <Bars n={5} />
            </div>
          </div>
        </>
      )
    case 'bold':
      return (
        <>
          <div className="hd">
            <i>{d.name.charAt(0)}</i>
            {n}
            <nav>
              <span>Home</span>
              <span>RSS</span>
            </nav>
          </div>
          <div className="hero">
            <div>
              <em>{'// Featured'}</em>
              <h5 className="clamp">{t0}</h5>
              <Bars n={3} />
            </div>
            <div className="art">{d.name.charAt(0)}</div>
          </div>
          <ul>
            <li>
              <b>01</b>
              <span>{t0}</span>
            </li>
            <li>
              <b>02</b>
              <span>{t1}</span>
            </li>
          </ul>
        </>
      )
    case 'press-machine':
      return (
        <>
          <div className="rule" />
          <div className="mast">{n}</div>
          <div className="tg">{tg}</div>
          <div className="dl">
            <span>No. 41 · Sunday</span>
            <span>Front page · Archive · Subscribe</span>
          </div>
          <div className="body">
            <div>
              <em>01 · Lead story</em>
              <h5 className="clamp">{t0}</h5>
              <p className="deck clamp">{tg}</p>
              <div className="c3">
                <Bars n={5} />
                <Bars n={5} />
                <Bars n={5} />
              </div>
            </div>
            <div className="idx">
              <em>Index</em>
              {Array.from({ length: 9 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          </div>
        </>
      )
    case 'one-signal':
      return (
        <>
          <div className="hd">
            <div>
              <b>{n}</b>
              <span>{tg}</span>
            </div>
            <nav>
              <i>■ Home</i>
              <span>Archive</span>
              <span>Subscribe</span>
            </nav>
          </div>
          <div className="meta">■ Issue 41 · Sunday</div>
          <em>■ 001 / Lead dispatch</em>
          <h5 className="clamp">{t0}</h5>
          <div className="row">
            <Bars n={3} />
            <div className="q">
              <Bars n={4} />
            </div>
          </div>
        </>
      )
    case 'cover-stock':
      return (
        <>
          <div className="hd">
            <b>{n}</b>
            {tg}
            <nav>Shelf · Catalogue · About</nav>
          </div>
          <div className="grid">
            <div className="cov big">
              <div className="ch">
                <span>{d.name}</span>
                <span>No. 41</span>
              </div>
              <em>Lead</em>
              <h5 className="clamp">{t0}</h5>
              <Bars n={3} />
            </div>
            <div>
              <p className="it clamp">{d.tagline}</p>
              <div className="stack">
                <div className="cov c2">
                  <div className="ch">
                    <span>No. 40</span>
                  </div>
                  <h6 className="clamp">{t1}</h6>
                </div>
                <div className="cov c3">
                  <div className="ch">
                    <span>No. 39</span>
                  </div>
                  <h6 className="clamp">{t2}</h6>
                </div>
                <div className="cov c4">
                  <div className="ch">
                    <span>No. 38</span>
                  </div>
                  <Bars n={3} />
                </div>
              </div>
            </div>
          </div>
        </>
      )
    case 'horizon':
      return (
        <>
          <div className="hd">
            {n}
            {tg}
            <nav>Archive · About</nav>
          </div>
          <div className="tl">
            <div>
              <small>February</small>
              <big>02</big>
            </div>
            <div>
              <small>March</small>
              <big>03</big>
            </div>
            <div>
              <small>September</small>
              <big>09</big>
            </div>
          </div>
          <span className="axis">
            <span className="flag" />
          </span>
          <div className="body">
            <p className="intro clamp">{d.tagline}</p>
            <div className="lead">
              <small>Sep 2 · 9 min read</small>
              <h5 className="clamp">{t0}</h5>
              <Bars n={2} />
            </div>
          </div>
        </>
      )
    case 'poster':
      return (
        <>
          <small>september 2 · 9 min read</small>
          <h5 className="clamp">{t0}</h5>
          <div className="side">
            <b>{d.name}</b> — {d.tagline}
          </div>
          <nav>
            <u>home</u>
            <span>archive</span>
            <span>rss</span>
          </nav>
        </>
      )
  }
}

/** A blog drawn in one look. Decorative: the name around it says what it is. */
export function BlogMock({
  look,
  content,
  className,
}: {
  look: string | null | undefined
  content: MockContent
  className?: string
}) {
  const id = asLook(look)
  return (
    <span className={`bm lk-${id}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <span className="in">
        <Body look={id} d={content} />
      </span>
    </span>
  )
}
