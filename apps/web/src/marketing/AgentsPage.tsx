import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { MarketingLayout } from './MarketingLayout'
import { Rv } from './Rv'
import { rise } from './hooks'
import { ArrowRight, Check } from './icons'

const MCP_URL = 'https://hotmetalapp.com/mcp'
const OPENAPI_URL = 'https://hotmetalapp.com/agents-api/v1/openapi.json'
const SKILL_URL = 'https://hotmetalapp.com/skills/use-hotmetal/SKILL.md'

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
  'Start a story and talk it through with the writer',
  'Draft, edit and publish',
  'Manage blogs, topics and ideas',
  'Run the idea scout',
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
          <a className="link" href="#api">Jump to the API <ArrowRight /></a>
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

      <section className="sec" id="api" aria-labelledby="api-h">
        <div className="wrap split flip">
          <Rv className="txt">
            <h2 id="api-h">Use the API.</h2>
            <p className="ans">Manage publications and topics, and have the writer draft and publish. You can also store posts you wrote, so an existing archive moves in with <code>POST /publications/{'{id}'}/posts</code>.</p>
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

      <section className="end" aria-labelledby="end-h">
        <Rv className="end-in">
          <h2 id="end-h">Make an account, then connect.</h2>
          <div className="cta-row">
            <Link className="btn btn-p lg" to="/sign-up">Start free</Link>
          </div>
          <p className="end-fine">Free plan. No credit card needed.</p>
        </Rv>
      </section>
    </MarketingLayout>
  )
}
