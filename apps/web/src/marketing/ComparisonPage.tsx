import { MarketingLayout } from './MarketingLayout'
import { FaqMark } from './icons'
import { chatgptComparison, ghostComparison, mediumComparison, substackComparison, typefullyComparison, type Comparison } from './comparison-copy'

const LEGACY_SIGNUP_URL = 'https://hotmetalapp.com/sign-up?utm_source=comparison&utm_medium=quill&utm_campaign=hm-20261216-comparison-pages'

const WORKFLOW = [
  ['Start with an idea.', 'Type it in, talk it through out loud, or pick one of the ideas Hot Metal found for your topics.'],
  ['Talk it through.', 'Hot Metal asks who the post is for and what the angle is, then researches the topic and gathers sources.'],
  ['Edit the draft.', 'You get a first draft in your voice. Change it by hand, ask for changes in chat, or leave notes on specific passages.'],
  ['Publish.', 'Post to your blog and share to LinkedIn and X. Autopilot can bring you ideas and drafts on your schedule. It publishes only when you choose write-and-publish mode.'],
]

export function SubstackComparisonPage() {
  return <ComparisonPage comparison={substackComparison} />
}

export function ChatGptComparisonPage() {
  return <ComparisonPage comparison={chatgptComparison} />
}

export function GhostComparisonPage() {
  return <ComparisonPage comparison={ghostComparison} />
}

export function MediumComparisonPage() {
  return <ComparisonPage comparison={mediumComparison} />
}

export function TypefullyComparisonPage() {
  return <ComparisonPage comparison={typefullyComparison} />
}

function ComparisonPage({ comparison }: { comparison: Comparison }) {
  const { competitor, signupCampaign, heading, intro, rows, chooseHotMetal, chooseCompetitor, usingBoth, faqs, closingHeading } = comparison
  const signupUrl = signupCampaign
    ? `/sign-up?utm_source=vs&utm_medium=organic&utm_campaign=${signupCampaign}`
    : LEGACY_SIGNUP_URL

  return (
    <MarketingLayout signupUrl={signupUrl}>
      <div className="pg comparison">
        <header className="pg-head">
          <h1>{heading}</h1>
          <p className="sub">{intro}</p>
          <ComparisonSignup signupUrl={signupUrl} />
        </header>

        <div className="pg-body">
          <section className="pg-sec">
            <h2 id="comparison-heading">Comparison table</h2>
            <div className="comparison-scroll" role="region" aria-labelledby="comparison-heading" tabIndex={0}>
              <table aria-labelledby="comparison-heading">
                <thead>
                  <tr>
                    <td />
                    <th scope="col">Hot Metal</th>
                    <th scope="col">{competitor}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([topic, hotMetal, other]) => (
                    <tr key={topic}>
                      <th scope="row">{topic}</th>
                      <td>{hotMetal}</td>
                      <td>{other}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="pg-sec">
            <div className="comparison-choices">
              <section>
                <h2 className="pg-h2">Choose Hot Metal if...</h2>
                <ul>{chooseHotMetal.map((reason) => <li key={reason}>{reason}</li>)}</ul>
              </section>
              <section>
                <h2 className="pg-h2">Choose {competitor} if...</h2>
                <ul>{chooseCompetitor.map((reason) => <li key={reason}>{reason}</li>)}</ul>
              </section>
            </div>
            <p className="pg-p">{usingBoth}</p>
          </div>

          <section className="pg-sec">
            <h2>How Hot Metal works</h2>
            <ol className="comparison-workflow">
              {WORKFLOW.map(([step, detail]) => (
                <li key={step}><strong>{step}</strong> {detail}</li>
              ))}
            </ol>
          </section>

          <section className="pg-sec" id="faq">
            <h2>FAQ</h2>
            <div className="qa">
              {faqs.map(({ question, answer }) => (
                <details key={question}>
                  <summary>{question}<FaqMark /></summary>
                  <p className="qa-a">{answer}</p>
                </details>
              ))}
            </div>
          </section>

          <section className="pg-cta">
            <h2 className="pg-h2">{closingHeading}</h2>
            <p className="pg-p">Talk an idea through. Hot Metal researches it, drafts it in your voice and publishes it.</p>
            <ComparisonSignup signupUrl={signupUrl} />
          </section>
        </div>
      </div>
    </MarketingLayout>
  )
}

function ComparisonSignup({ signupUrl }: { signupUrl: string }) {
  return (
    <>
      <a className="btn btn-p lg comparison-signup" href={signupUrl}>Start writing free</a>
      <p className="fine">Free plan. No credit card needed.</p>
    </>
  )
}
