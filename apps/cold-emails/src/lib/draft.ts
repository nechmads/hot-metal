import { briefSchema, type Brief, type Email, type Mode, type Recipient, type Sender } from '../../shared/contract'
import { reviewers } from './api'

export interface Draft {
  mode: Mode
  reviewers: string[]
  council: boolean
  brief: Brief
}

export const emptyBrief = (): Brief => briefSchema.parse({})
export const freshDraft = (): Draft => ({ mode: 'rewrite', reviewers: reviewers.map(({ id }) => id), council: true, brief: emptyBrief() })

/** What someone typed or pasted into the page before its script had arrived (main.tsx). */
export const typedEarly = { subject: '', body: '', email: '' }

/** What was kept in the browser, if it still makes sense to this version of the page. */
export function restoreDraft(kept: Partial<Draft> | null): Draft {
  const fresh = freshDraft()
  const early = typedEarly.subject === '' && typedEarly.body === '' ? null : { subject: typedEarly.subject, body: typedEarly.body }
  if (kept === null) return early === null ? fresh : { ...fresh, brief: { ...fresh.brief, email: early } }
  // Each part on its own, and the email as it was: one field that is too long doesn't lose the rest.
  const { sender, recipient, preferences } = briefSchema.shape
  const brief = {
    email: { subject: kept.brief?.email?.subject ?? '', body: kept.brief?.email?.body ?? '' },
    sender: sender.safeParse(kept.brief?.sender).data ?? fresh.brief.sender,
    recipient: recipient.safeParse(kept.brief?.recipient).data ?? fresh.brief.recipient,
    preferences: preferences.safeParse(kept.brief?.preferences).data ?? fresh.brief.preferences,
  }
  const chosen = (kept.reviewers ?? []).filter((id) => reviewers.some((reviewer) => reviewer.id === id))
  return {
    mode: kept.mode ?? fresh.mode,
    reviewers: chosen.length > 0 ? chosen : fresh.reviewers,
    council: kept.council ?? true,
    brief: early === null ? brief : withEmail(brief, early),
  }
}

interface FieldInfo<Key extends string> {
  key: Key
  label: string
  hint?: string
  long?: boolean
}

export const senderFields: { first: FieldInfo<keyof Sender>[]; more: FieldInfo<keyof Sender>[] } = {
  first: [
    { key: 'name', label: 'Your name' },
    { key: 'company', label: 'Your company' },
    { key: 'offer', label: 'What you offer', hint: 'In a sentence or two, as you would say it out loud.', long: true },
    { key: 'proof', label: 'What you can prove', hint: 'Results, customers or numbers you are allowed to name.', long: true },
  ],
  more: [
    { key: 'website', label: 'Website' },
    { key: 'description', label: 'What the company does' },
    { key: 'differentiators', label: 'What makes it different' },
    { key: 'credentials', label: 'Your experience and credentials' },
    { key: 'story', label: 'The founder’s story', long: true },
  ],
}

export const recipientFields: { first: FieldInfo<keyof Recipient>[]; more: FieldInfo<keyof Recipient>[] } = {
  first: [
    { key: 'name', label: 'Their name' },
    { key: 'role', label: 'Their role' },
    { key: 'company', label: 'Their company' },
    { key: 'observations', label: 'What you noticed', hint: 'Something real: news, a post, a page on their site, a job ad.', long: true },
  ],
  more: [
    { key: 'website', label: 'Their website' },
    { key: 'description', label: 'What the company does' },
    { key: 'challenges', label: 'Problems you know they have' },
    { key: 'relationship', label: 'How you know each other', hint: 'Leave empty if you don’t.' },
    { key: 'research', label: 'Everything else you found', long: true },
  ],
}

/** Made-up emails to try it with, one that needs help and one that hardly does. */
export const examples = {
  bad: {
    email: {
      subject: 'Re: quick question',
      body: 'Hi Dana,\n\nHope this email finds you well! I loved your recent podcast.\n\nWe are a cutting-edge AI platform that helps companies like yours 10x their revenue. Our world-class solution seamlessly unlocks insights across your entire inventory workflow.\n\nAre your stores losing money? I know you’re busy, but I’d love to jump on a 30-minute call tomorrow to show you a demo. You can also check out our website, read our case studies or connect with me on LinkedIn.\n\nBest,\nSam',
    },
    instructions: 'Dana runs operations at a retailer with 14 stores, and wrote publicly that they build their inventory report by hand every Monday. We sell a tool that compares stock records between stores and lists the ones that don’t match. We have no results to quote yet, and Dana doesn’t know us.',
  },
  good: {
    email: {
      subject: 'Your returns portal for Germany',
      body: 'Hi Max,\n\nYour launch post mentioned a separate returns portal for Germany. Are the return instructions in both markets kept by one team, or two?\n\nI ask because we review translated customer instructions for places where two versions drift apart.\n\nWould it help to see the checklist we use?\n\nRae',
    },
    instructions: 'Max leads support at a shop that just opened in Germany. We review localized customer instructions. The checklist exists and is free to share. Max doesn’t know us.',
  },
}

/** The example this brief still is, in part at least. Its facts came with its email, and go with it. */
const exampleIn = ({ preferences }: Brief) => Object.values(examples).find(({ instructions }) => preferences.instructions === instructions)

/** What makes an email that email: greetings and sign-offs are the same in many. */
const paragraphs = (text: string): string[] => text.split(/\n+/).filter((line) => line.length > 30)

/** The brief with another email in it. What an example said about its made-up people must not reach a review of a real one. */
export function withEmail(brief: Brief, email: Email): Brief {
  const example = exampleIn(brief)
  const now = new Set(paragraphs(email.body))
  const kept = example === undefined ? 0 : paragraphs(example.email.body).filter((line) => now.has(line)).length
  if (example === undefined || kept > 0) return { ...brief, email }
  return { ...brief, email, preferences: { ...brief.preferences, instructions: '', touch: '' } }
}

/** Writing starts from the visitor's own words, so an example stays behind. */
export const withoutExample = (brief: Brief): Brief => (exampleIn(brief) === undefined ? brief : withEmail(brief, { subject: '', body: '' }))

const LABELS: Record<string, string> = {
  objective: 'What should happen next?',
  cta: 'What you ask them to do',
  instructions: 'Anything else they should know',
  ...Object.fromEntries([senderFields, recipientFields].flatMap(({ first, more }) => [...first, ...more]).map(({ key, label }) => [key, label])),
}

/** What is longer than the reviewers can read, said so the visitor can shorten it. Nothing is cut without them knowing. */
export function tooLong(mode: Mode, brief: Brief): string {
  const checked = briefSchema.safeParse(mode === 'write' ? { ...brief, email: {} } : brief)
  const issue = checked.error?.issues.find(({ code }) => code === 'too_big')
  if (issue?.code !== 'too_big') return ''
  const [part, key] = issue.path as [keyof Brief, string]
  const length = String((brief[part] as Record<string, unknown>)[key]).trim().length
  const what = part === 'email' ? (key === 'subject' ? 'Your subject' : 'Your email') : `“${LABELS[key] ?? key}”`
  return `${what} is ${length.toLocaleString('en')} characters long. The reviewers can read ${issue.maximum.toLocaleString('en')}.`
}
