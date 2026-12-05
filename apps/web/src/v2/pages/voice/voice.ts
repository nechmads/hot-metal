import type { AnalyzeUrlResponse, WritingStyle } from '@/lib/types'

/** "yourblog.com" → "https://yourblog.com"; null when it isn't a web address. */
export function blogUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(withScheme)
    if (!url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

/** The first sentence or two of a voice's sample, short enough for a card. */
export function sampleQuote(text: string | null | undefined, max = 170): string | null {
  const clean = text?.replace(/\s+/g, ' ').trim()
  if (!clean) return null
  const sentences = clean.match(/[^.!?]+[.!?]+["”’)]*\s*/g) ?? [clean]
  let quote = ''
  for (const s of sentences) {
    if (quote && (quote + s).length > max) break
    quote += s
  }
  quote = quote.trim()
  return quote.length > max ? `${quote.slice(0, max - 1).trimEnd()}…` : quote
}

type ToneGuide = NonNullable<AnalyzeUrlResponse['tone_guide']>

/** A few things the analysis noticed, as short chips. */
export function traitsOf(guide: ToneGuide, max = 4): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of [...(guide.voice?.personality_traits ?? []), ...(guide.sentence_patterns?.notable_patterns ?? [])]) {
    const trait = t.trim()
    if (!trait || trait.length > 48 || seen.has(trait.toLowerCase())) continue
    seen.add(trait.toLowerCase())
    out.push(trait.charAt(0).toUpperCase() + trait.slice(1))
    if (out.length === max) break
  }
  return out
}

/** The writer's own voices first (newest first), then the built-in ones. */
export function splitStyles(styles: readonly WritingStyle[]) {
  return {
    own: styles.filter((s) => !s.isPrebuilt).sort((a, b) => b.createdAt - a.createdAt),
    builtIn: styles.filter((s) => s.isPrebuilt).sort((a, b) => a.createdAt - b.createdAt),
  }
}
