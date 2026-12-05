import { describe, expect, it } from 'vitest'
import { blogHost, blogReady, POST_SLUG, postUrl, slugify } from '../src/v2/lib/blog-url'
import { plainText, threadText, toHtml, toLinkedIn, toMarkdown, toXThread, xLength } from '../src/v2/lib/export'

const body = `Specs are cheap.

## Why it works

- They show **gaps** early
- They take *an hour*

Read [the study](https://example.com/study).`

describe('blog addresses', () => {
  const pub = { slug: 'notes', customDomain: null, domainStatus: null }
  it('uses the hotmetalapp subdomain until a custom domain is live', () => {
    expect(blogHost(pub)).toBe('notes.hotmetalapp.com')
    expect(blogHost({ ...pub, customDomain: 'notes.dev', domainStatus: 'pending_dns' })).toBe('notes.hotmetalapp.com')
    expect(postUrl({ ...pub, customDomain: 'notes.dev', domainStatus: 'active' }, 'hello')).toBe('https://notes.dev/hello')
  })
  it('knows when an EmDash blog can take posts', () => {
    expect(blogReady({ cmsProvider: 'emdash', cmsProvisioningStatus: 'provisioning' })).toBe(false)
    expect(blogReady({ cmsProvider: 'emdash', cmsProvisioningStatus: 'ready' })).toBe(true)
    expect(blogReady({ cmsProvider: 'sonicjs', cmsProvisioningStatus: null })).toBe(true)
  })
  it('makes post addresses the server accepts', () => {
    expect(slugify('Why Café Specs Win: A 2026 Guide!')).toBe('why-cafe-specs-win-a-2026-guide')
    expect(POST_SLUG.test(slugify('Why Café Specs Win'))).toBe(true)
    expect(slugify('日本語')).toBe('')
    expect(slugify('word '.repeat(40)).length).toBeLessThanOrEqual(80)
    expect(slugify('word '.repeat(40)).endsWith('-')).toBe(false)
  })
})

describe('take it elsewhere', () => {
  it('adds the title as the Markdown heading once', () => {
    expect(toMarkdown('Specs', body).startsWith('# Specs\n\nSpecs are cheap.')).toBe(true)
    expect(toMarkdown('Specs', '# Already titled\n\nText')).toBe('# Already titled\n\nText\n')
  })
  it('renders HTML', () => {
    const html = toHtml('Specs', body)
    expect(html).toContain('<h1>Specs</h1>')
    expect(html).toContain('<strong>gaps</strong>')
    expect(html).toContain('<a href="https://example.com/study">the study</a>')
  })
  it('turns Markdown into plain text with bullets', () => {
    expect(plainText(body)).toBe(
      'Specs are cheap.\n\nWhy it works\n\n• They show gaps early\n• They take an hour\n\nRead the study.',
    )
    expect(plainText('a snake_case_name and 2*3*4')).toBe('a snake_case_name and 2*3*4')
  })
  it('writes a LinkedIn post with the link once the story is live', () => {
    expect(toLinkedIn('Specs', 'Text.')).toBe('Specs\n\nText.')
    expect(toLinkedIn('Specs', 'Text.', 'https://notes.dev/specs')).toBe(
      'Specs\n\nText.\n\nRead it on my blog: https://notes.dev/specs',
    )
  })
})

describe('X threads', () => {
  it('keeps a short story in one post without a number', () => {
    expect(toXThread('Specs', 'Short.')).toEqual(['Specs\n\nShort.'])
  })
  it('splits long stories into numbered posts within the limit', () => {
    const long = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} says something worth reading about specs.`).join(' ')
    const posts = toXThread('Specs', `${long}\n\n${long}`, 'https://notes.dev/specs')
    expect(posts.length).toBeGreaterThan(2)
    posts.forEach((p, i) => {
      expect(xLength(p)).toBeLessThanOrEqual(280)
      expect(p.endsWith(` ${i + 1}/${posts.length}`)).toBe(true)
    })
    expect(posts[0].startsWith('Specs')).toBe(true)
    expect(posts[posts.length - 1]).toContain('https://notes.dev/specs')
    // Nothing is lost or reordered.
    const words = posts.map((p) => p.replace(/ \d+\/\d+$/, '')).join(' ').split(/\s+/)
    expect(words.filter((w) => w === 'Sentence')).toHaveLength(24)
  })
  it('cuts a word longer than a post', () => {
    const posts = toXThread('T', 'a'.repeat(600))
    posts.forEach((p) => expect(xLength(p)).toBeLessThanOrEqual(280))
    expect(posts.map((p) => p.replace(/ \d+\/\d+$/, '').replace(/^T\n\n/, '')).join('').replace(/T/g, '')).toBe(
      'a'.repeat(600),
    )
  })
  it('counts links as 23 characters', () => {
    expect(xLength(`see https://example.com/${'x'.repeat(200)}`)).toBe(4 + 23)
    expect(threadText(['a 1/2', 'b 2/2'])).toBe('a 1/2\n\n---\n\nb 2/2')
  })
})
