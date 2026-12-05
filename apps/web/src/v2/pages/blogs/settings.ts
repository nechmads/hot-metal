import type { PublicationConfig } from '@/lib/types'
import type { PubChanges } from './usePubSave'

/** The blog's own words, as the settings page edits them. */
export interface About {
  name: string
  tagline: string
  description: string
  defaultAuthor: string
  writingTone: string
}

export function aboutOf(pub: PublicationConfig): About {
  return {
    name: pub.name ?? '',
    tagline: pub.tagline ?? '',
    description: pub.description ?? '',
    defaultAuthor: pub.defaultAuthor ?? '',
    writingTone: pub.writingTone ?? '',
  }
}

/**
 * What to save, comparing what the server has with what was typed; null when
 * nothing changed. Empty optional fields are cleared (null). A blog always
 * keeps a name and an author, so those two are skipped while empty.
 */
export function aboutChanges(saved: About, typed: About): PubChanges | null {
  const changes: PubChanges = {}
  const differs = (key: keyof About) => typed[key].trim() !== saved[key].trim()
  if (differs('name') && typed.name.trim()) changes.name = typed.name.trim()
  if (differs('defaultAuthor') && typed.defaultAuthor.trim()) changes.defaultAuthor = typed.defaultAuthor.trim()
  if (differs('tagline')) changes.tagline = typed.tagline.trim() || null
  if (differs('description')) changes.description = typed.description.trim() || null
  if (differs('writingTone')) changes.writingTone = typed.writingTone.trim() || null
  return Object.keys(changes).length ? changes : null
}

/** "blog.example.com"; null when it isn't a domain the server would take. */
export function domainInput(raw: string): string | null {
  const d = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\.$/, '')
  if (d.length > 253) return null
  // Labels of letters, digits and inner hyphens; a letters-only ending, as the server requires.
  return /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.[a-z]{2,63}$/.test(d) ? d : null
}

/** An apex domain (example.com) needs CNAME flattening at its DNS provider; www. doesn't. */
export function isApex(domain: string): boolean {
  return domain.split('.').length === 2
}
