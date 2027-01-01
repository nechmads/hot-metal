import { createAnthropic, type AnthropicLanguageModelOptions } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'
import config from '../../council/models.json'
import type { Usage } from '../../shared/contract'

/** Keys and overrides the model layer reads. All optional: only the providers in use need a key. */
export interface ModelEnv {
  ANTHROPIC_API_KEY?: string
  OPENAI_API_KEY?: string
  GOOGLE_GENERATIVE_AI_API_KEY?: string
  /** "provider:model", over council/models.json. */
  EXPERT_MODEL?: string
  COUNCIL_MODEL?: string
  /** JSON of reviewer id to "provider:model". */
  REVIEWER_MODELS?: string
}

export type Effort = 'low' | 'medium' | 'high'

export interface ModelChoice {
  /** "provider:model" */
  id: string
  effort: Effort
  maxOutputTokens: number
}

export function chooseModel(env: ModelEnv, role: 'council' | { reviewer: string }): ModelChoice {
  const defaults = role === 'council' ? config.council : config.expert
  const own = role === 'council' ? env.COUNCIL_MODEL : ((JSON.parse(env.REVIEWER_MODELS || '{}') as Record<string, string>)[role.reviewer] ?? env.EXPERT_MODEL)
  return { id: own || defaults.model, effort: defaults.effort as Effort, maxOutputTokens: defaults.maxOutputTokens }
}

/** The model itself, and what its provider has to be told. */
export function openModel(env: ModelEnv, choice: ModelChoice): { model: LanguageModel; providerOptions: Record<string, Record<string, never>> } {
  const split = choice.id.indexOf(':')
  const [provider, name] = [choice.id.slice(0, split), choice.id.slice(split + 1)]
  const key = (value: string | undefined, variable: string): string => {
    if (!value) throw new Error(`${variable} is not set, and ${choice.id} needs it`)
    return value
  }
  switch (provider) {
    case 'anthropic': {
      const options: AnthropicLanguageModelOptions = {
        effort: choice.effort,
        // Named outright: the SDK's fallback for models it doesn't know is a forced tool call, which current models refuse.
        structuredOutputMode: 'outputFormat',
        // A safety classifier's false alarm is answered by another model instead of failing the review.
        ...(/opus-5|sonnet-5|fable-5/.test(name) ? { fallbacks: 'default' as const } : {}),
      }
      return { model: createAnthropic({ apiKey: key(env.ANTHROPIC_API_KEY, 'ANTHROPIC_API_KEY') })(name), providerOptions: { anthropic: options as Record<string, never> } }
    }
    case 'openai':
      return {
        model: createOpenAI({ apiKey: key(env.OPENAI_API_KEY, 'OPENAI_API_KEY') })(name),
        // Visitors' emails are not kept for later retrieval.
        providerOptions: { openai: { reasoningEffort: choice.effort, store: false } as unknown as Record<string, never> },
      }
    case 'google':
      return { model: createGoogleGenerativeAI({ apiKey: key(env.GOOGLE_GENERATIVE_AI_API_KEY, 'GOOGLE_GENERATIVE_AI_API_KEY') })(name), providerOptions: {} }
    default:
      throw new Error(`"${choice.id}" is not a model: write it as anthropic:…, openai:… or google:…`)
  }
}

interface Price {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** Dollars per million tokens are micro-dollars per token. */
export function costMicroUsd(modelId: string, usage: Omit<Usage, 'costMicroUsd'>): number | null {
  const price = (config.pricingUsdPerMillionTokens as Record<string, Price>)[modelId]
  if (price === undefined) return null
  const fresh = Math.max(0, usage.inputTokens - usage.cacheReadTokens - usage.cacheWriteTokens)
  return Math.round(fresh * price.input + usage.cacheReadTokens * price.cacheRead + usage.cacheWriteTokens * price.cacheWrite + usage.outputTokens * price.output)
}

export function addUsage(usages: readonly (Usage | null)[]): Usage | null {
  const known = usages.filter((usage) => usage !== null)
  if (known.length === 0) return null
  const sum = (key: 'inputTokens' | 'outputTokens' | 'cacheReadTokens' | 'cacheWriteTokens') => known.reduce((total, usage) => total + usage[key], 0)
  return {
    inputTokens: sum('inputTokens'),
    outputTokens: sum('outputTokens'),
    cacheReadTokens: sum('cacheReadTokens'),
    cacheWriteTokens: sum('cacheWriteTokens'),
    // One unpriced model makes the whole unknown, not smaller.
    costMicroUsd: known.some((usage) => usage.costMicroUsd === null) ? null : known.reduce((total, usage) => total + usage.costMicroUsd!, 0),
  }
}
