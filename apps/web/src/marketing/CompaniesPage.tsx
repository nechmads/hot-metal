import { Link } from 'react-router'
import { MarketingLayout } from './MarketingLayout'
import { Rv } from './Rv'
import { rise } from './hooks'
import { ArrowRight, Check } from './icons'

const NORTHWIND = [
  { sq: 'E', bg: '#1c1917', name: 'Northwind Engineering', voice: 'Voice: Priya, CTO', mode: 'Autopilot' },
  { sq: 'P', bg: '#57534e', name: 'Product Notes', voice: 'Voice: product team', mode: 'Semi-autopilot' },
  { sq: 'S', bg: '#44403c', name: 'The Support Desk', voice: 'Voice: Sam, support lead', mode: 'Semi-autopilot' },
  { sq: 'C', bg: '#78716c', name: 'Changelog', voice: 'Voice: house style', mode: 'Autopilot' },
  { sq: 'H', bg: '#e7e5e4', color: '#1c1917', name: 'Hiring at Northwind', voice: 'Voice: people team', mode: 'Hand-written' },
]

const DESTINATIONS = [
  { name: 'Its blog', detail: 'engineering.northwind.com' },
  { name: 'LinkedIn', detail: 'Shared with the post' },
  { name: 'X', detail: 'Shared with the post' },
  { name: 'RSS feed', detail: 'For readers and other tools' },
]

function Feature({ children }: { children: string }) {
  return <li><Check />{children}</li>
}

/** /companies: many blogs, each with its own topics, voice, look and schedule. */
export function CompaniesPage() {
  return (
    <MarketingLayout>
      <section className="pfold" aria-labelledby="h1">
        <h1 id="h1" className="rise" style={rise(1)}>Scale a content machine.</h1>
        <p className="sub rise" style={rise(2)}>Many blogs, each with its own topics, voice, look and domain. Each one runs on the schedule you set.</p>
        <div className="cta-row rise" style={rise(3)}>
          <Link className="btn btn-p lg" to="/sign-up">Start free</Link>
          <a className="link" href="mailto:hello@hotmetalapp.com">Talk to us about Enterprise <ArrowRight /></a>
        </div>
        <div className="surf co hero-card rise" style={rise(4)}>
          <div className="co-top"><b>Northwind</b><span>5 blogs · example</span></div>
          <ul>
            {NORTHWIND.map((b) => (
              <li key={b.name}>
                <span className="sq" style={{ background: b.bg, color: b.color }}>{b.sq}</span>
                <span className="nm"><b>{b.name}</b><small>{b.voice}</small></span>
                <span className="md">{b.mode}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec" aria-labelledby="own-h">
        <div className="wrap split">
          <Rv className="txt">
            <h2 id="own-h">Every blog, its own voice.</h2>
            <p className="ans">Topics, voice, look and custom domain, set blog by blog.</p>
          </Rv>
          <Rv className="surf">
            <div className="card-top"><b>Product Notes</b></div>
            <ul className="rows">
              <li><span className="k">Topics</span><span className="v tags"><span>releases</span><span>roadmap</span><span>customer stories</span></span></li>
              <li><span className="k">Voice</span><span className="v">Product team, written for customers</span></li>
              <li><span className="k">Look</span><span className="v look"><span className="spec-aa" aria-hidden="true">Aa</span>Editorial</span></li>
              <li><span className="k">Domain</span><span className="v">notes.northwind.com</span></li>
            </ul>
          </Rv>
        </div>
      </section>

      <section className="sec" aria-labelledby="run-h">
        <div className="wrap split flip">
          <Rv className="txt">
            <h2 id="run-h">As much as you want.</h2>
            <p className="ans">Autopilot writes and publishes. Semi-autopilot waits for review, or only suggests ideas. Each blog keeps its own schedule.</p>
          </Rv>
          <Rv className="surf">
            <div className="card-top"><b>Schedules</b></div>
            <ul className="rows modes">
              <li><span className="sq" style={{ background: '#1c1917' }}>E</span><span className="v"><b>Northwind Engineering</b><small>3 posts a week, published</small></span><span className="pill ink">Autopilot</span></li>
              <li><span className="sq" style={{ background: '#57534e' }}>P</span><span className="v"><b>Product Notes</b><small>Weekly, waits for review</small></span><span className="pill">Semi-autopilot</span></li>
              <li><span className="sq" style={{ background: '#44403c' }}>S</span><span className="v"><b>The Support Desk</b><small>Ideas only</small></span><span className="pill">Semi-autopilot</span></li>
            </ul>
          </Rv>
        </div>
      </section>

      <section className="sec" aria-labelledby="flow-h">
        <div className="wrap">
          <Rv className="head">
            <h2 id="flow-h">One post, everywhere it goes.</h2>
            <p className="ans">Each post lands on its blog, goes out to LinkedIn and X, and joins the RSS feed. Your own agents read it through the API or the MCP connector, and an existing archive moves in the same way.</p>
          </Rv>
          <Rv className="flow">
            <div className="surf flow-post">
              <p className="pb-h">How we cut our build times in half</p>
              <p className="pb-blog">Northwind Engineering</p>
            </div>
            <svg className="flow-lines" viewBox="0 0 160 300" preserveAspectRatio="none" aria-hidden="true">
              <path pathLength={1} d="M0 150C80 150 80 30 160 30" />
              <path pathLength={1} d="M0 150C80 150 80 90 160 90" />
              <path pathLength={1} d="M0 150H160" />
              <path pathLength={1} d="M0 150C80 150 80 210 160 210" />
              <path pathLength={1} d="M0 150C80 150 80 270 160 270" />
            </svg>
            <ul className="flow-to" aria-label="Where the post goes">
              {DESTINATIONS.map((d) => (
                <li key={d.name}><b>{d.name}</b><span>{d.detail}</span></li>
              ))}
              <li><b>Your own agents</b><code>GET /publications/{'{id}'}/posts</code></li>
            </ul>
          </Rv>
          <Rv as="p" className="center flow-foot">
            <Link className="link" to="/ai-agents">The API and MCP connector <ArrowRight /></Link>
          </Rv>
        </div>
      </section>

      <section className="sec" id="plans" aria-labelledby="plans-h">
        <div className="wrap">
          <Rv className="center">
            <h2 id="plans-h">Growth, or Enterprise.</h2>
          </Rv>
          <div className="plans">
            <Rv as="article" className="plan">
              <h3>Growth</h3>
              <p className="price"><small>from</small>$9<small>/month</small></p>
              <ul>
                <Feature>5 blogs</Feature>
                <Feature>10 posts a week per blog</Feature>
                <Feature>5 custom voices</Feature>
                <Feature>Talk calls up to 30 minutes</Feature>
              </ul>
              <Link className="btn btn-p" to="/pricing">Choose Growth</Link>
            </Rv>
            <Rv as="article" className="plan">
              <h3>Enterprise</h3>
              <p className="price">Let’s talk</p>
              <ul>
                <Feature>Unlimited blogs</Feature>
                <Feature>Unlimited posts a week</Feature>
                <Feature>Unlimited custom voices</Feature>
                <Feature>Dedicated support and an SLA</Feature>
              </ul>
              <a className="btn btn-s" href="mailto:hello@hotmetalapp.com">Contact us</a>
            </Rv>
          </div>
        </div>
      </section>

      <section className="end" aria-labelledby="end-h">
        <Rv className="end-in">
          <h2 id="end-h">Start your first company blog today.</h2>
          <div className="cta-row">
            <Link className="btn btn-p lg" to="/sign-up">Start free</Link>
            <a className="link" href="mailto:hello@hotmetalapp.com">hello@hotmetalapp.com</a>
          </div>
          <p className="end-fine">Free plan. No credit card needed.</p>
        </Rv>
      </section>
    </MarketingLayout>
  )
}
