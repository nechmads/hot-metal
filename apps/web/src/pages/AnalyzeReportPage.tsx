import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router'
import { MarketingLayout } from '@/marketing/MarketingLayout'
import { AnalysisReportViewer } from '../components/analysis-report'
import { AnalysisAnimation } from '../components/analysis-report/AnalysisAnimation'
import type { AnalysisReport } from '@hotmetal/content-analyzer/types'

type PageState = 'loading' | 'pending' | 'ready' | 'error'

export function AnalyzeReportPage() {
  const { reportId } = useParams<{ reportId: string }>()
  const [state, setState] = useState<PageState>('loading')
  const [report, setReport] = useState<AnalysisReport | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!reportId) {
      setError('No report ID provided.')
      setState('error')
      return
    }

    let cancelled = false
    let retryCount = 0
    const maxRetries = 30 // ~1 minute of polling

    async function fetchReport() {
      try {
        const response = await fetch(`/public-api/reports/${reportId}`)
        const data = await response.json() as {
          status: string
          data?: AnalysisReport
          error?: string
          reportId?: string
        }

        if (cancelled) return

        if (data.status === 'pending') {
          setState('pending')
          // Poll again after a delay
          if (retryCount < maxRetries) {
            retryCount++
            setTimeout(fetchReport, 3000)
          } else {
            setError('Analysis is taking longer than expected. Check your email for the report link.')
            setState('error')
          }
          return
        }

        if (data.status === 'ready' && data.data) {
          setReport(data.data)
          setState('ready')
          return
        }

        throw new Error(data.error || 'Failed to load report')
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load report')
        setState('error')
      }
    }

    fetchReport()
    return () => { cancelled = true }
  }, [reportId])

  return (
    <MarketingLayout>
      <div className="pg">
        <div className="report">
          {/* Loading skeleton (the page's heading is screen-reader only until the report arrives) */}
          {state === 'loading' && (
            <div aria-busy="true">
              <h1 className="sr">Loading your report</h1>
              <div className="skel" style={{ height: 160 }} />
              <div className="feat">
                <div className="skel" style={{ height: 192 }} />
                <div className="skel" style={{ height: 192 }} />
              </div>
              <div className="skel" style={{ height: 256, marginTop: 16 }} />
            </div>
          )}

          {/* Pending — still analyzing */}
          {state === 'pending' && (
            <div className="surf state-card">
              <h1 className="pg-h2">Your report is being prepared</h1>
              <p>
                We're still analyzing your content. This usually takes under a minute.
              </p>
              <AnalysisAnimation />
            </div>
          )}

          {/* Ready — render report */}
          {state === 'ready' && report && (
            <AnalysisReportViewer report={report} />
          )}

          {/* Error */}
          {state === 'error' && (
            <div className="surf state-card">
              <h1 className="pg-h2">Report not found</h1>
              <p className="form-err" role="alert">{error}</p>
              <Link to="/analyze" className="btn btn-p">
                Run a new analysis
              </Link>
            </div>
          )}

          {/* Bottom CTA */}
          <section className="pg-cta">
            <h2 className="pg-h2">Want to optimize your content automatically?</h2>
            <p className="pg-p">
              Hot Metal writes, publishes, and scores your content with AI — so every article is optimized for AI visibility from day one.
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
