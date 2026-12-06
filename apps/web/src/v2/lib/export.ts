import { marked } from 'marked'

/**
 * "Take it elsewhere": a draft as Markdown, HTML, a LinkedIn post or an X
 * thread, ready to paste somewhere else. Drafts are Markdown without the
 * title, which is stored on its own.
 */

/** X counts every link as 23 characters, however long it is. */
const X_LINK = 23
const X_MAX = 280
/** Room left at the end of each post for its number (` 12/34`). */
const X_COUNTER = 8

/** The draft body, with the title as its heading unless it already starts with one. */
export function toMarkdown(title: string, body: string): string {
  const text = body.trim()
  if (!title.trim() || /^#\s/.test(text)) return `${text}\n`
  return `# ${title.trim()}\n\n${text}\n`
}

/** The same as HTML. */
export function toHtml(title: string, body: string): string {
  return marked.parse(toMarkdown(title, body), { async: false }).trim()
}

/**
 * Markdown as plain text for networks that don't render it: no markers, links
 * reduced to their words, list items as bullets.
 */
export function plainText(md: string): string {
  return (
    md
      // Fenced code keeps its content.
      .replace(/```[^\n]*\n([\s\S]*?)```/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, '')
      .replace(/^>\s?/gm, '')
      .replace(/^(\s*)[-*+]\s+/gm, '$1• ')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1$2')
      .replace(/(^|[^\w_])_(?!\s)([^_\n]+?)_(?!\w)/g, '$1$2')
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  )
}

/** A LinkedIn post: the title, the story as plain text, and a link to it once it's live. */
export function toLinkedIn(title: string, body: string, url?: string): string {
  const parts = [title.trim(), plainText(body)].filter(Boolean)
  if (url) parts.push(`Read it on my blog: ${url}`)
  return parts.join('\n\n')
}

/** Characters X counts for a post (links count as 23). */
export function xLength(text: string): number {
  return text.replace(/https?:\/\/\S+/g, 'x'.repeat(X_LINK)).length
}

/** Pieces no longer than `max`: whole sentences where possible, then words. */
function pieces(paragraph: string, max: number): string[] {
  if (xLength(paragraph) <= max) return [paragraph]
  const out: string[] = []
  let current = ''
  const push = (unit: string, joiner: string) => {
    const next = current ? `${current}${joiner}${unit}` : unit
    if (xLength(next) <= max) {
      current = next
      return true
    }
    if (current) out.push(current)
    current = ''
    return false
  }
  for (const sentence of paragraph.split(/(?<=[.!?…])\s+/)) {
    if (push(sentence, ' ')) continue
    if (xLength(sentence) <= max) {
      current = sentence
      continue
    }
    for (const word of sentence.split(/\s+/)) {
      if (push(word, ' ')) continue
      // A single word longer than a post: cut it.
      let rest = word
      while (xLength(rest) > max) {
        out.push(rest.slice(0, max))
        rest = rest.slice(max)
      }
      current = rest
    }
  }
  if (current) out.push(current)
  return out
}

/**
 * An X thread: the title, then the story in posts of at most 280 characters,
 * split between paragraphs, then sentences, then words, and numbered `1/n`.
 * The link, once the story is live, goes in the last post.
 */
export function toXThread(title: string, body: string, url?: string): string[] {
  const max = X_MAX - X_COUNTER
  const units = [title.trim(), ...plainText(body).split(/\n{2,}/)]
    .map((u) => u.trim())
    .filter(Boolean)
    .flatMap((u) => pieces(u, max))
  if (url) units.push(url)
  const posts: string[] = []
  let current = ''
  for (const unit of units) {
    const next = current ? `${current}\n\n${unit}` : unit
    if (xLength(next) <= max) current = next
    else {
      posts.push(current)
      current = unit
    }
  }
  if (current) posts.push(current)
  return posts.length > 1 ? posts.map((p, i) => `${p} ${i + 1}/${posts.length}`) : posts
}

/** A thread as one block of text, posts separated by a rule, to paste post by post. */
export function threadText(posts: string[]): string {
  return posts.join('\n\n---\n\n')
}
