import { tool } from 'ai'
import { z } from 'zod'
import { AlexanderApi, logger } from '@hotmetal/shared'
import type { WriterAgent } from '../agent/writer-agent'

/** How long Alexander may research before it must write its answer. */
const RESEARCH_TIME_BUDGET_SECONDS = { standard: 150, deep: 360 } as const
/**
 * Extra wait past the budget. A job only checks its budget between iterations,
 * and one batch of page reads can hold it for up to 5 minutes, after which it
 * still writes the answer. Cancelling never yields an answer, so wait it out.
 */
const RESEARCH_WAIT_GRACE_SECONDS = 300

export interface ResearchToolOptions {
  /**
   * Only fast research (about a minute). For callers that can't wait minutes:
   * voice mode answers a live call, and auto-write runs under a 9-minute limit.
   */
  quickResearchOnly?: boolean
}

function transitionToResearching(agent: WriterAgent): void {
  if (agent.state.writingPhase === 'interviewing') {
    agent.setWritingPhase('researching')
  }
}

export function createResearchTools(agent: WriterAgent, { quickResearchOnly = false }: ResearchToolOptions = {}) {
  const env = agent.getEnv()
  const client = new AlexanderApi(env.ALEXANDER_API_URL, env.ALEXANDER_API_KEY)

  const crawl_url = tool({
    description:
      'Fetch and parse a specific URL to extract its content for citation. Returns the page title, description, and a content excerpt. Use this to verify sources or extract information from a specific webpage.',
    inputSchema: z.object({
      url: z.string().url().describe('The URL to crawl and extract content from'),
    }),
    execute: async ({ url }) => {
      logger('web').info('crawl_url called', { component: 'research', url })
      try {
        transitionToResearching(agent)

        const result = await client.crawl({ url, output: 'markdown' })

        const trimmedContent = result.result.content.length > 3000
          ? result.result.content.slice(0, 3000) + '\n\n[Content truncated — first 3000 characters shown]'
          : result.result.content

        return {
          success: true,
          url,
          title: result.metadata.title ?? null,
          description: result.metadata.description ?? null,
          content: trimmedContent,
          cached: result.cache_hit,
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to crawl URL',
        }
      }
    },
  })

  const research_topic = tool({
    description: quickResearchOnly
      ? 'Perform multi-source research on a topic: it searches, reads the sources, synthesizes findings, and returns an answer with citations. Takes about a minute. Use when a question needs more than a single fact.'
      : 'Perform multi-source research on a topic. This is the most thorough research tool — it searches multiple sources, reads them, synthesizes findings, and returns an answer with citations. Levels: fast (about a minute), standard (usually 3-5 minutes, at most about 8), deep (usually under 8 minutes, at most about 11). Use for comprehensive research when the user wants well-sourced, in-depth content, and tell the user how long it will take.',
    inputSchema: z.object({
      question: z.string().describe('The research question to investigate'),
      level: quickResearchOnly
        ? z.enum(['fast']).default('fast').describe('Only fast research is available here')
        : z.enum(['fast', 'standard', 'deep']).default('standard').describe('Research depth: fast (quick answer), standard (balanced), deep (most thorough, slowest)'),
      seedUrls: z.array(z.string().url()).optional().describe('Optional seed URLs to include in research'),
    }),
    execute: async ({ question, level, seedUrls }, { abortSignal }) => {
      logger('web').info('research_topic called', { component: 'research', question, level })
      try {
        transitionToResearching(agent)

        const params = { question, seed_urls: seedUrls }
        let result
        if (level === 'fast') {
          result = await client.researchFast(params, abortSignal)
        } else {
          // Alexander ignores the level inside a job, so the time budget is what
          // makes standard and deep differ. Jobs check it between iterations and
          // then write the answer, so allow a few minutes past it before giving up.
          const budgetSeconds = RESEARCH_TIME_BUDGET_SECONDS[level]
          const job = await client.startResearchJob(
            { ...params, level, budgets: { time_seconds: budgetSeconds } },
            abortSignal,
          )
          logger('web').info('research_topic job started', { component: 'research', jobId: job.job_id, level })
          result = await client.waitForResearchJob(job.job_id, {
            timeoutMs: (budgetSeconds + RESEARCH_WAIT_GRACE_SECONDS) * 1000,
            signal: abortSignal,
          })
        }

        const citations = result.citations ?? []
        const topCitations = citations.slice(0, 10).map((c) => ({
          url: c.url,
          title: c.title ?? null,
          snippet: c.snippet ? (c.snippet.length > 200 ? c.snippet.slice(0, 200) + '...' : c.snippet) : null,
        }))

        if (!result.answer) {
          return { success: false, error: 'Research finished without an answer' }
        }

        return {
          success: true,
          answer: result.answer,
          citations: topCitations,
          totalCitations: citations.length,
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Research failed',
        }
      }
    },
  })

  const search_web = tool({
    description:
      'Search the web for information relevant to the blog post topic. Returns search results with titles, URLs, and snippets. Use for quick fact-finding and discovering relevant sources.',
    inputSchema: z.object({
      query: z.string().describe('The search query'),
      maxResults: z.number().int().min(1).max(50).default(5).describe('Maximum number of results to return (1-50)'),
      recency: z.enum(['day', 'week', 'month', 'year']).optional().describe('Filter results by recency'),
    }),
    execute: async ({ query, maxResults, recency }) => {
      logger('web').info('search_web called', { component: 'research', query, maxResults, recency })
      try {
        transitionToResearching(agent)

        const result = await client.search({ query, max_results: maxResults, recency })

        const results = result.results.map((r) => ({
          title: r.title,
          url: r.url,
          snippet: r.snippet,
        }))

        return {
          success: result.success,
          query,
          results,
          totalResults: results.length,
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Web search failed',
        }
      }
    },
  })

  const search_news = tool({
    description:
      'Search for recent news articles on a topic. Use this for time-sensitive topics, current events, and when the user wants up-to-date information.',
    inputSchema: z.object({
      query: z.string().describe('The news search query'),
      maxResults: z.number().int().min(1).max(50).default(5).describe('Maximum number of results to return (1-50)'),
      recency: z.enum(['day', 'week', 'month', 'year']).optional().describe('Filter by recency'),
    }),
    execute: async ({ query, maxResults, recency }) => {
      logger('web').info('search_news called', { component: 'research', query, maxResults, recency })
      try {
        transitionToResearching(agent)

        const result = await client.searchNews({
          query,
          max_results: maxResults,
          recency,
        })

        const results = result.results.map((r) => ({
          title: r.title,
          link: r.link,
          snippet: r.snippet,
          date: r.date ?? null,
          source: r.source ?? null,
        }))

        return {
          success: result.success,
          query,
          results,
          totalResults: results.length,
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'News search failed',
        }
      }
    },
  })

  const ask_question = tool({
    description:
      'Ask a factual question and get a concise answer with sources. Backed by Perplexity AI. Use for quick fact-checking, definitions, and straightforward questions that need a direct answer.',
    inputSchema: z.object({
      question: z.string().describe('The question to ask'),
      context: z.string().optional().describe('Optional context to help refine the answer'),
    }),
    execute: async ({ question, context }) => {
      logger('web').info('ask_question called', { component: 'research', question })
      try {
        transitionToResearching(agent)

        const result = await client.askQuestion({
          question,
          context,
          includeSources: true,
        })

        return {
          success: result.success,
          answer: result.answer,
          sources: result.sources,
        }
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Question answering failed',
        }
      }
    },
  })

  return { crawl_url, research_topic, search_web, search_news, ask_question }
}
