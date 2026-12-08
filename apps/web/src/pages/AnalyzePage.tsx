import { useState } from 'react'
import { Link } from 'react-router'
import { MarketingLayout } from '@/marketing/MarketingLayout'
import { AnalysisAnimation } from '../components/analysis-report/AnalysisAnimation'

const REPORT_CONTENTS = [
  {
    title: 'Crawler Access Testing',
    description: 'We test your page as Googlebot, ChatGPT, Perplexity, and Bing to see who can access your content.',
  },
  {
    title: '17 Scoring Dimensions',
    description: 'From retrieval eligibility to evidence density — every signal that affects AI citation.',
  },
  {
    title: 'Platform-Specific Fit',
    description: 'See how your content performs on each AI platform independently.',
  },
  {
    title: 'Quick Wins & Priorities',
    description: 'Actionable recommendations sorted by impact — know exactly what to fix first.',
  },
]

type PageState = 'form' | 'analyzing' | 'success' | 'error'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function AnalyzePage() {
  const [state, setState] = useState<PageState>('form')
  const [email, setEmail] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [submittedUrl, setSubmittedUrl] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Please enter a valid email address.')
      return
    }

    try {
      new URL(url)
    } catch {
      setError('Please enter a valid URL (including https://).')
      return
    }

    setState('analyzing')
    setSubmittedUrl(url)

    try {
      const response = await fetch('/public-api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), url: url.trim() }),
      })

      const data = await response.json() as { error?: string; reportId?: string }

      if (!response.ok) {
        throw new Error(data.error || 'Analysis request failed')
      }

      // Brief delay to let the animation finish its sequence
      setTimeout(() => setState('success'), 3000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setState('error')
    }
  }

  return (
    <MarketingLayout>
      <div className="pg">
        {/* Hero (the "Free AEO/GEO Analysis" label sits under the headline, never above it) */}
        <header className="pg-head">
          <h1>Analyze Your Content for AI Visibility</h1>
          <p className="sub">
            See how well your content performs when AI answer engines — Google AI Overviews,
            ChatGPT Search, Perplexity, and Bing Copilot — decide whether to cite you.
          </p>
          <p className="fine">Free AEO/GEO Analysis</p>
        </header>

        <div className="pg-body">
          {/* Form / Animation / Success / Error */}
          {state === 'form' && (
            <div className="surf form-card">
              <form onSubmit={handleSubmit}>
                <div className="field">
                  <label htmlFor="email">Your email</label>
                  <input
                    id="email"
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="url">URL to analyze</label>
                  <input
                    id="url"
                    type="url"
                    className="input"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://yourblog.com/article"
                    required
                  />
                </div>

                {error && (
                  <p className="form-err" role="alert">{error}</p>
                )}

                <button type="submit" className="btn btn-p lg">
                  Analyze My Content
                </button>

                <p className="fine">
                  We'll score your content across 17 AEO/GEO dimensions and email you the full report.
                </p>
              </form>
            </div>
          )}

          {state === 'analyzing' && (
            <div className="surf state-card">
              <h2>Analyzing your content...</h2>
              <p className="state-url">{submittedUrl}</p>
              <AnalysisAnimation />
            </div>
          )}

          {state === 'success' && (
            <div className="surf state-card">
              <h2>Your report is on the way!</h2>
              <p>
                We'll email your full report to <b>{email}</b> shortly.
              </p>
              <p className="state-url">{submittedUrl}</p>
              <button
                type="button"
                onClick={() => {
                  setState('form')
                  setUrl('')
                  setError('')
                }}
                className="btn btn-s"
              >
                Analyze another URL
              </button>
            </div>
          )}

          {state === 'error' && (
            <div className="surf state-card">
              <h2>Something went wrong</h2>
              <p className="form-err" role="alert">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setState('form')
                  setError('')
                }}
                className="btn btn-p"
              >
                Try again
              </button>
            </div>
          )}

          {/* What you'll get section */}
          <section className="pg-sec">
            <h2>What's in your report</h2>
            <div className="feat">
              {REPORT_CONTENTS.map((feature) => (
                <div key={feature.title}>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Bottom CTA */}
          <section className="pg-cta">
            <h2 className="pg-h2">Want AI-optimized content automatically?</h2>
            <p className="pg-p">
              Hot Metal writes, publishes, and optimizes your content with AI — so you can focus on your business.
            </p>
            <div className="cta-row">
              <Link to="/sign-up" className="btn btn-p lg">
                Start writing free
              </Link>
            </div>
          </section>
        </div>
      </div>
    </MarketingLayout>
  )
}
