import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { MarketingLayout } from './MarketingLayout'
import { Rv } from './Rv'
import { rise } from './hooks'
import { ArrowRight, Check } from './icons'

const MCP_URL = 'https://hotmetalapp.com/mcp'
const OPENAPI_URL = 'https://hotmetalapp.com/agents-api/v1/openapi.json'
const SKILL_URL = 'https://hotmetalapp.com/skills/use-hotmetal/SKILL.md'
const LLMS_URL = 'https://hotmetalapp.com/.well-known/llms.txt'

/** Copies the text of the element with `sourceId`; where the clipboard is unavailable it selects it instead. */
function CopyButton({ sourceId }: { sourceId: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const selectAll = (node: Node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }

  const copy = () => {
    const source = document.getElementById(sourceId)
    if (!source) return
    const done = () => {
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1600)
    }
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(source.textContent ?? '').then(done, () => selectAll(source))
    else selectAll(source)
  }

  return <button type="button" className="copy-btn" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
}

/** One of the connector card's access switches: a demo of the choices, not saved anywhere. */
function AccessSwitch({ id, label, initial }: { id: string; label: string; initial: boolean }) {
  const [on, setOn] = useState(initial)
  return (
    <li>
      <span id={id}>{label}</span>
      <button type="button" className="sw" role="switch" aria-checked={on} aria-labelledby={id} onClick={() => setOn((v) => !v)} />
    </li>
  )
}

const CAN = [
  'Find ideas: run the scout on a blog’s topics and read what it found',
  'Start a story and talk it through with the writer',
  'Draft from a title and instructions, with research and sources',
  'Edit drafts, then publish to the blog and share to LinkedIn and X',
  'Manage blogs and topics, and choose the voice for a story',
  'Store posts you wrote, so an archive moves in',
]

/** The five Agents API calls that take a blog from fresh ideas to a published post. */
const PIPELINE: Array<{ method: 'GET' | 'POST'; path: string; title: string; desc: string }> = [
  { method: 'POST', path: '/publications/{id}/scout/run', title: 'Find ideas', desc: 'The scout searches the blog’s topics and writes up ideas.' },
  { method: 'GET', path: '/publications/{id}/ideas?status=new', title: 'Pick one', desc: 'Each idea comes with a title, an angle, a summary and sources.' },
  { method: 'POST', path: '/publications/{id}/drafts/generate', title: 'Draft it', desc: 'Send a title and instructions. Hot Metal researches and writes.' },
  { method: 'GET', path: '/sessions/{id}/drafts/{version}', title: 'Read the draft', desc: 'The full text of the latest draft, by the version number Hot Metal returned.' },
  { method: 'POST', path: '/sessions/{id}/publish', title: 'Publish', desc: 'One call publishes to the blog and shares to LinkedIn and X.' },
]

const USES = [
  { title: 'A blog that runs itself', desc: 'An agent watches your field, picks the best angles and publishes on a schedule you set.' },
  { title: 'Posts as a workflow step', desc: 'Ship a release and a post goes out. Close a deal and the case study follows.' },
  { title: 'A network of blogs', desc: 'Many blogs, each with its own topics and voice, run by one agent through one API.' },
  { title: 'An editor in chief', desc: 'An agent reviews ideas, assigns stories, approves drafts and keeps the calendar.' },
]

const SAFE: Array<{ k: string; v: string }> = [
  { k: 'Access', v: 'A connected assistant sees only the blogs you pick, and publishes or shares only if you allow it. Revoke it any time.' },
  { k: 'Limits', v: 'Drafts Hot Metal writes and publishes for an agent count toward your plan’s posts a week per blog, so nothing runs away.' },
  { k: 'Webhooks', v: 'Signed with HMAC-SHA256, sent only over HTTPS, and never to local or private addresses.' },
]

/** /ai-agents: connect an assistant over MCP, or build on the Agents API. */
export function AgentsPage() {
  return (
    <MarketingLayout>
      <section className="pfold" aria-labelledby="h1">
        <h1 id="h1" className="rise" style={rise(1)}>Write with Hot Metal from your assistant.</h1>
        <p className="sub rise" style={rise(2)}>Add one connector to Claude or another MCP assistant, choose what it may touch, then ask: “Start a story in Hot Metal about…”</p>
        <div className="cta-row rise" style={rise(3)}>
          <Link className="btn btn-p lg" to="/sign-up">Start free</Link>
          <a className="link" href="#pipeline">Jump to the API <ArrowRight /></a>
        </div>
        <div className="surf hero-card setup rise" id="connect" style={rise(4)}>
          <div className="setup-url">
            <p className="setup-k" id="url-k">Connector URL</p>
            <div className="url" role="group" aria-labelledby="url-k"><code id="mcpUrl">{MCP_URL}</code><CopyButton sourceId="mcpUrl" /></div>
          </div>
          <div className="setup-grid">
            <fieldset className="setup-set">
              <legend className="setup-k">Blogs it can use</legend>
              <ul className="toggles">
                <AccessSwitch id="sw-a" label="Field Notes" initial />
                <AccessSwitch id="sw-b" label="Weekend Projects" initial={false} />
              </ul>
            </fieldset>
            <fieldset className="setup-set">
              <legend className="setup-k">What it may do</legend>
              <ul className="toggles">
                <AccessSwitch id="sw-c" label="Publish" initial />
                <AccessSwitch id="sw-d" label="Share to LinkedIn" initial={false} />
                <AccessSwitch id="sw-e" label="Share to X" initial={false} />
              </ul>
            </fieldset>
          </div>
          <p className="card-foot">Revoke access any time. For assistants that read skills: <a href={SKILL_URL}>use-hotmetal/SKILL.md</a></p>
        </div>
      </section>

      <section className="sec" aria-labelledby="can-h">
        <div className="wrap split">
          <Rv className="txt">
            <h2 id="can-h">The whole story, start to finish.</h2>
            <p className="ans">Everything happens in your Hot Metal account, with the access you chose.</p>
          </Rv>
          <Rv className="surf">
            <ul className="can">
              {CAN.map((line) => <li key={line}><Check />{line}</li>)}
            </ul>
          </Rv>
        </div>
      </section>

      <section className="sec" id="pipeline" aria-labelledby="pipe-h">
        <div className="wrap">
          <Rv className="head">
            <h2 id="pipe-h">From idea to published post in five calls.</h2>
            <p className="ans">A researched, sourced post, live on the blog and shared, with no browser in between.</p>
          </Rv>
          <Rv as="ol" className="surf pipe">
            {PIPELINE.map((step) => (
              <li key={step.path}>
                <span className="pipe-t"><b>{step.title}</b><span>{step.desc}</span></span>
                <code className="pipe-c"><span className={step.method === 'GET' ? 'm get' : 'm'}>{step.method}</span>{step.path}</code>
              </li>
            ))}
          </Rv>
          <p className="center pipe-foot">Without a <code>webhookUrl</code>, the draft call waits for the finished draft. With one, it returns at once and posts the result to your URL.</p>
        </div>
      </section>

      <section className="sec" aria-labelledby="build-h">
        <div className="wrap">
          <Rv className="head">
            <h2 id="build-h">What you can build.</h2>
          </Rv>
          <Rv className="uses">
            {USES.map((u) => (
              <div key={u.title} className="use">
                <h3>{u.title}</h3>
                <p>{u.desc}</p>
              </div>
            ))}
          </Rv>
        </div>
      </section>

      <section className="sec" id="api" aria-labelledby="api-h">
        <div className="wrap split flip">
          <Rv className="txt">
            <h2 id="api-h">Bring your archive.</h2>
            <p className="ans">Store the posts you already wrote with one call each. <code>publishedAt</code> keeps every post’s original date.</p>
            <p className="more"><a className="link" href={OPENAPI_URL}>Read the OpenAPI spec <ArrowRight /></a></p>
          </Rv>
          <Rv as="figure" className="code">
            <figcaption className="code-top"><span>curl</span><CopyButton sourceId="curl" /></figcaption>
            <pre tabIndex={0} aria-label="Example request"><code id="curl"><span className="c"># Base URL  https://hotmetalapp.com/agents-api/v1</span>{'\n'}<span className="c"># Auth      a bearer token: the hm_… key from your dashboard</span>{'\n'}<span className="c"># publishedAt keeps the post's original date</span>{`
curl -X POST "https://hotmetalapp.com/agents-api/v1/publications/$PUBLICATION_ID/posts" \\
  -H "Authorization: Bearer $HOTMETAL_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d `}<span className="s">{`'{
    "title": "What I got wrong about pricing my first product",
    "markdown": "I priced my first product at $9 a month because I was scared of the word no.",
    "publishedAt": "2025-09-02T09:00:00Z"
  }'`}</span></code></pre>
          </Rv>
        </div>
      </section>

      <section className="sec" aria-labelledby="safe-h">
        <div className="wrap split">
          <Rv className="txt">
            <h2 id="safe-h">Safe by default.</h2>
            <p className="ans">Agents work inside your account, with your rules.</p>
          </Rv>
          <Rv className="surf">
            <ul className="rows">
              {SAFE.map((r) => <li key={r.k}><span className="k">{r.k}</span><span className="v">{r.v}</span></li>)}
            </ul>
          </Rv>
        </div>
      </section>

      <section className="end" aria-labelledby="end-h">
        <Rv className="end-in">
          <h2 id="end-h">Make an account, then connect.</h2>
          <div className="cta-row">
            <Link className="btn btn-p lg" to="/sign-up">Start free</Link>
          </div>
          <p className="end-fine">Free plan. No credit card needed.</p>
          <p className="res">
            <a className="link" href={OPENAPI_URL}>OpenAPI spec</a>
            <a className="link" href={LLMS_URL}>llms.txt</a>
            <a className="link" href={SKILL_URL}>Agent skill</a>
          </p>
        </Rv>
      </section>
    </MarketingLayout>
  )
}
