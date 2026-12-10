// --- Request types ---

export interface CrawlParams {
  url: string
  /** How Alexander fetches the page. Defaults to 'auto' (it picks the strategy). */
  mode?: 'auto' | 'fetch' | 'extract' | 'render'
  /** Format of `result.content`. Defaults to 'markdown'. */
  output?: 'markdown' | 'text' | 'html' | 'structured'
}

/**
 * POST /research. `fast` answers in the same response; `standard` and `deep`
 * start a background job instead (see `startResearchJob`). Alexander does not
 * pass the level on to the job itself, so `budgets` is what actually bounds a
 * job: without `time_seconds` it runs until it is confident (often 5+ minutes).
 */
export interface ResearchParams {
  question: string
  seed_urls?: string[]
  budgets?: { time_seconds?: number; max_sources?: number }
}

export interface SearchParams {
  query: string
  max_results?: number
  recency?: 'day' | 'week' | 'month' | 'year'
  domains?: string[]
  exclude_domains?: string[]
}

export interface SearchNewsParams {
  query: string
  max_results?: number
  recency?: 'day' | 'week' | 'month' | 'year'
  language?: string
  country?: string
}

export interface QuestionParams {
  question: string
  context?: string
  maxTokens?: number
  includeSources?: boolean
}

// --- Response types ---

export interface CrawlResponse {
  cache_hit: boolean
  result: {
    content: string
    format: string
  }
  metadata: {
    title?: string
    description?: string
    url?: string
    language?: string
    [key: string]: unknown
  }
}

export interface ResearchCitation {
  url: string
  title?: string
  /** Present on fast research; job results carry no snippet. */
  snippet?: string
}

/** Result of fast research, and of a finished research job. */
export interface ResearchResponse {
  success: boolean
  /** May be empty when a job was cancelled before it produced an answer. */
  answer?: string
  citations?: ResearchCitation[]
  metadata?: Record<string, unknown>
}

export interface ResearchJobCreated {
  job_id: string
  status: string
  status_url: string
  result_url: string
}

export type ResearchJobStatusValue = 'pending' | 'running' | 'completed' | 'failed'

/**
 * GET /research/jobs/:id. Alexander answers in camelCase from the job itself,
 * or in snake_case from its database fallback; `status` and `error` exist in
 * both.
 */
export interface ResearchJobStatus {
  status: ResearchJobStatusValue
  error?: { code?: string; message?: string } | null
  completionReason?: string | null
  completion_reason?: string | null
}

export interface WaitForResearchOptions {
  /** Give up (and cancel the job) after this long. */
  timeoutMs: number
  pollIntervalMs?: number
  /** Aborting stops waiting and cancels the job. */
  signal?: AbortSignal
}

export interface SearchResult {
  title: string
  url: string
  snippet: string
}

export interface SearchResponse {
  success: boolean
  results: SearchResult[]
  provider?: string
  metadata?: Record<string, unknown>
}

export interface NewsResult {
  title: string
  link: string
  snippet: string
  date?: string
  source?: string
}

export interface SearchNewsResponse {
  success: boolean
  results: NewsResult[]
  metadata?: Record<string, unknown>
}

export interface QuestionSource {
  url: string
  title?: string
}

export interface QuestionResponse {
  success: boolean
  answer: string
  sources: QuestionSource[]
  metadata?: Record<string, unknown>
}

export interface ToneGuideParams {
  url?: string
  rss_feed?: string
  max_posts?: number
  model?: string
}

export interface ToneGuideVoice {
  person?: string
  formality?: string
  personality_traits?: string[]
}

export interface ToneGuideSentencePatterns {
  avg_length?: string
  complexity?: string
  notable_patterns?: string[]
}

export interface ToneGuideStructure {
  opening_style?: string
  closing_style?: string
  paragraph_length?: string
  use_of_headings?: string
  transition_style?: string
}

export interface ToneGuideVocabulary {
  level?: string
  favorite_phrases?: string[]
  jargon_usage?: string
  power_words?: string[]
}

export interface ToneGuideContentPatterns {
  use_of_examples?: string
  use_of_data?: string
  storytelling_approach?: string
  humor_style?: string
}

export interface ToneGuideResponse {
  success: boolean
  tone_guide?: {
    system_prompt?: string
    voice?: ToneGuideVoice
    sentence_patterns?: ToneGuideSentencePatterns
    structure?: ToneGuideStructure
    vocabulary?: ToneGuideVocabulary
    rhetorical_devices?: string[]
    content_patterns?: ToneGuideContentPatterns
    dos?: string[]
    donts?: string[]
    sample_rewrite?: string
  }
  metadata?: Record<string, unknown>
}

// --- Client ---

export class AlexanderApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message)
    this.name = 'AlexanderApiError'
  }
}

export class AlexanderApi {
  constructor(
    private baseUrl: string,
    private apiKey: string,
  ) {}

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    timeoutMs = 30_000,
    signal?: AbortSignal,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    }

    const timeout = AbortSignal.timeout(timeoutMs)
    const res = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    })

    if (!res.ok) {
      const errorBody = await res.text().catch(() => '')
      throw new AlexanderApiError(`Alexander API ${method} ${path} failed: ${res.status}`, res.status, errorBody)
    }

    return res.json() as Promise<T>
  }

  async crawl(params: CrawlParams): Promise<CrawlResponse> {
    return this.request('POST', '/crawl', params)
  }

  /** Fast research: the answer comes back in this response. */
  async researchFast(params: ResearchParams, signal?: AbortSignal): Promise<ResearchResponse> {
    return this.request('POST', '/research', { ...params, level: 'fast' }, 120_000, signal)
  }

  /** Standard/deep research: starts a background job and returns its id. */
  async startResearchJob(
    params: ResearchParams & { level: 'standard' | 'deep' },
    signal?: AbortSignal,
  ): Promise<ResearchJobCreated> {
    return this.request('POST', '/research', params, 30_000, signal)
  }

  async getResearchJob(jobId: string, signal?: AbortSignal): Promise<ResearchJobStatus> {
    return this.request('GET', `/research/jobs/${encodeURIComponent(jobId)}`, undefined, 30_000, signal)
  }

  /** Only succeeds once the job is completed; Alexander returns 400 before that. */
  async getResearchJobResult(jobId: string, signal?: AbortSignal): Promise<ResearchResponse> {
    return this.request('GET', `/research/jobs/${encodeURIComponent(jobId)}/result`, undefined, 30_000, signal)
  }

  async cancelResearchJob(jobId: string): Promise<void> {
    await this.request('POST', `/research/jobs/${encodeURIComponent(jobId)}/cancel`)
  }

  /**
   * Polls a research job until it completes, then returns its result. Throws
   * if the job fails, if `timeoutMs` passes, or if `signal` aborts; in the
   * last two cases the job is cancelled so it stops spending Alexander credits.
   * A failed status check is retried on the next poll rather than giving up:
   * the job keeps running on Alexander either way, and cancelling would throw
   * away minutes of research.
   */
  async waitForResearchJob(jobId: string, options: WaitForResearchOptions): Promise<ResearchResponse> {
    const { timeoutMs, pollIntervalMs = 10_000, signal } = options
    const deadline = Date.now() + timeoutMs
    let jobEnded = false
    let lastCheckError: unknown

    try {
      while (true) {
        signal?.throwIfAborted()
        let job: ResearchJobStatus | null = null
        try {
          job = await this.getResearchJob(jobId, signal)
        } catch (error) {
          signal?.throwIfAborted()
          // A bad key or an unknown job won't fix itself; anything else may be a blip.
          if (error instanceof AlexanderApiError && isPermanentFailure(error.status)) throw error
          lastCheckError = error
        }

        if (job?.status === 'completed') {
          jobEnded = true
          return await this.getResearchJobResult(jobId, signal).catch(async () => {
            await abortableSleep(2_000, signal)
            return this.getResearchJobResult(jobId, signal)
          })
        }
        if (job?.status === 'failed') {
          jobEnded = true
          throw new Error(`Research job failed: ${job.error?.message ?? 'no reason given'}`)
        }
        if (Date.now() >= deadline) {
          const why = job ? '' : ` (last status check failed: ${lastCheckError instanceof Error ? lastCheckError.message : 'unknown error'})`
          throw new Error(`Research did not finish within ${formatDuration(timeoutMs)}${why}`)
        }
        await abortableSleep(Math.min(pollIntervalMs, Math.max(deadline - Date.now(), 0)), signal)
      }
    } catch (error) {
      if (!jobEnded) await this.cancelResearchJob(jobId).catch(() => {})
      throw error
    }
  }

  async search(params: SearchParams): Promise<SearchResponse> {
    return this.request('POST', '/search', params)
  }

  async searchNews(params: SearchNewsParams): Promise<SearchNewsResponse> {
    return this.request('POST', '/search/news', params)
  }

  async askQuestion(params: QuestionParams): Promise<QuestionResponse> {
    return this.request('POST', '/questions', params)
  }

  async toneGuide(params: ToneGuideParams): Promise<ToneGuideResponse> {
    return this.request('POST', '/writing/tone-guide', params, 300_000)
  }
}

function isPermanentFailure(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429
}

function formatDuration(ms: number): string {
  if (ms < 120_000) return `${Math.round(ms / 1000)} seconds`
  return `${Number((ms / 60_000).toFixed(1))} minutes`
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}
