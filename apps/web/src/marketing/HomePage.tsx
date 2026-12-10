import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { savePendingIdea } from '@/lib/pending-idea'
import { MarketingLayout } from './MarketingLayout'
import { Rv } from './Rv'
import { rise, useIsSignedIn } from './hooks'
import { ArrowRight, Check, FaqMark } from './icons'
import { Autopilot } from './home/Autopilot'
import { HowItWorks } from './home/HowItWorks'
import { IdeaBox } from './home/IdeaBox'
import { BlogLooks, TalkSection, VoiceSection } from './home/Scenes'
import { SignupSheet } from './home/SignupSheet'

const FAQ = [
  { q: 'Do I need a blog to start?', a: 'No. Write without one and copy the finished story anywhere. You can start a blog any time.' },
  { q: 'Do I control what gets published?', a: 'Always. Nothing is published unless you publish it, or you set a blog’s Autopilot to write and publish.' },
  { q: 'What does Talk cost?', a: 'Talk is included in every plan. Calls run up to 10 minutes on Creator and up to 30 minutes on Growth.' },
  { q: 'Can I use my own domain?', a: 'Your blog can live on your own domain.' },
]

function PlanFeature({ children }: { children: string }) {
  return <li><Check />{children}</li>
}

/**
 * The home page: one quiet box, then how Hot Metal helps, its moments, pricing,
 * questions, and the same box again.
 */
export function HomePage() {
  const navigate = useNavigate()
  const signedIn = useIsSignedIn()
  // null: the sheet is closed. '' opens it with no idea to quote.
  const [sheetIdea, setSheetIdea] = useState<string | null>(null)
  const openerRef = useRef<HTMLTextAreaElement | null>(null)

  // Every way into the box leads to the first story: a signed-in writer goes
  // straight to the dashboard (the composer picks the idea up), anyone else
  // gets the sign-up sheet.
  const onGo = (idea: string, field: HTMLTextAreaElement | null) => {
    if (signedIn) {
      savePendingIdea(idea)
      navigate('/dashboard')
      return
    }
    openerRef.current = field
    setSheetIdea(idea)
  }

  const onSheetClose = () => {
    setSheetIdea(null)
    // Back to the box the idea came from. Deferred a frame: the dialog's own
    // focus restore (to the button pressed) runs after its close event.
    const field = openerRef.current
    requestAnimationFrame(() => field?.focus({ preventScroll: true }))
  }

  return (
    <MarketingLayout variant="home">
      {/* Hero: one quiet box. Submitting it opens the sign-up sheet. */}
      <section className="fold" id="hero" aria-labelledby="h1">
        <h1 id="h1" className="rise" style={rise(1)}>The best way to write and publish in your own voice.</h1>
        <p className="sub rise" style={rise(2)}>Talk an idea through. Hot Metal researches it, drafts it in your voice, and publishes it.</p>
        <IdeaBox formId="box" className="rise" style={rise(3)} onGo={onGo} />
        <p className="hero-fine rise" style={rise(4)}>Free plan. No credit card needed.</p>
      </section>

      <HowItWorks />
      <Autopilot />

      {/* Written for your audience: one idea, two openings, set on the page */}
      <section className="sec" id="audience" aria-labelledby="aud-h">
        <div className="wrap">
          <Rv className="head">
            <h2 id="aud-h">Written for your audience.</h2>
            <p className="ans">Hot Metal shapes every post for the readers you want to reach and what you want the post to do. One idea, two readers:</p>
          </Rv>
          <Rv className="aud">
            <div className="aud-pair">
              <div className="aud-c">
                <p className="aud-open">Your first price isn’t a number. It’s a guess about how much you trust what you built. Mine said: not much.</p>
                <p className="aud-for">for first-time founders</p>
              </div>
              <div className="aud-c">
                <p className="aud-open">If you’ve ever quoted a day rate and watched the client say yes too fast, you already know what this post is about.</p>
                <p className="aud-for">for freelancers setting rates</p>
              </div>
            </div>
          </Rv>
        </div>
      </section>

      <TalkSection />
      <VoiceSection />
      <BlogLooks />

      {/* Two light teasers: assistants and companies */}
      <section className="sec ways-sec" aria-label="More ways to use Hot Metal">
        <div className="wrap">
          <div className="ways">
            <Rv className="way" id="assistant">
              <p className="way-line">Connect Claude, then say “Start a story in Hot Metal about…”</p>
              <Link className="link" to="/ai-agents">Hot Metal for agents <ArrowRight /></Link>
            </Rv>
            <Rv className="way" id="companies">
              <p className="way-line">Many blogs, each with its own topics, voice and schedule.</p>
              <Link className="link" to="/companies">Hot Metal for companies <ArrowRight /></Link>
            </Rv>
          </div>
        </div>
      </section>

      <section className="pricing" id="pricing" aria-labelledby="price-h">
        <div className="wrap">
          <Rv className="center">
            <h2 id="price-h">Free to start.</h2>
          </Rv>
          <div className="plans">
            <Rv as="article" className="plan">
              <h3>Creator</h3>
              <p className="price">Free</p>
              <ul>
                <PlanFeature>2 blogs</PlanFeature>
                <PlanFeature>3 posts a week per blog</PlanFeature>
                <PlanFeature>Talk calls up to 10 minutes</PlanFeature>
              </ul>
              <Link className="btn btn-p" to="/sign-up">Start writing free</Link>
            </Rv>
            <Rv as="article" className="plan">
              <h3>Growth</h3>
              <p className="price"><small>from</small>$9<small>/month</small></p>
              <ul>
                <PlanFeature>5 blogs</PlanFeature>
                <PlanFeature>10 posts a week per blog</PlanFeature>
                <PlanFeature>5 custom voices</PlanFeature>
                <PlanFeature>Talk calls up to 30 minutes</PlanFeature>
              </ul>
              <Link className="btn btn-s" to="/pricing">Choose Growth</Link>
            </Rv>
          </div>
          <p className="center compare"><Link className="link" to="/pricing">Compare plans <ArrowRight /></Link></p>
        </div>
      </section>

      <section className="faq" id="faq" aria-labelledby="faq-h">
        <div className="wrap">
          <Rv className="center">
            <h2 id="faq-h">Questions, answered.</h2>
          </Rv>
          <div className="qa">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}<FaqMark /></summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Closing box: the same box, the same sheet */}
      <section className="end" aria-labelledby="end-h">
        <Rv className="end-in">
          <h2 className="h2" id="end-h">The blogging platform for the AI era.</h2>
          <IdeaBox idSuffix="2" formId="endbox" onGo={onGo} />
          <p className="end-fine">Free plan. No credit card needed.</p>
        </Rv>
      </section>

      <SignupSheet idea={sheetIdea} onClose={onSheetClose} />
    </MarketingLayout>
  )
}
