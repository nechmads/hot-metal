import { briefSchema, type Brief, type Mode, type Recipient, type Sender } from '../../shared/contract'
import { reviewers } from './api'

export interface Draft {
  mode: Mode
  reviewers: string[]
  brief: Brief
}

export const emptyBrief = (): Brief => briefSchema.parse({})
export const freshDraft = (): Draft => ({ mode: 'rewrite', reviewers: reviewers.map(({ id }) => id), brief: emptyBrief() })

/** What someone typed or pasted into the page before its script had arrived (main.tsx). */
export const typedEarly = { subject: '', body: '', email: '', offer: '', observations: '', objective: '' }

/** What was kept in the browser, if it still makes sense to this version of the page. */
export function restoreDraft(kept: Partial<Draft> | null): Draft {
  const fresh = freshDraft()
  const { subject, body, offer, observations, objective } = typedEarly
  const early = subject === '' && body === '' ? null : { subject, body }
  // Each part on its own, and the email as it was: one field that is too long doesn't lose the rest.
  const { sender, recipient, preferences } = briefSchema.shape
  const brief = {
    email: { subject: kept?.brief?.email?.subject ?? '', body: kept?.brief?.email?.body ?? '' },
    sender: sender.safeParse(kept?.brief?.sender).data ?? fresh.brief.sender,
    recipient: recipient.safeParse(kept?.brief?.recipient).data ?? fresh.brief.recipient,
    preferences: preferences.safeParse(kept?.brief?.preferences).data ?? fresh.brief.preferences,
  }
  const chosen = (kept?.reviewers ?? []).filter((id) => reviewers.some((reviewer) => reviewer.id === id))
  return {
    // The page opens on testing, so an email typed before this is there to be tested.
    mode: kept?.mode === 'write' && early === null ? 'write' : fresh.mode,
    reviewers: chosen.length > 0 ? chosen : fresh.reviewers,
    brief: {
      email: early ?? brief.email,
      sender: { ...brief.sender, ...(offer && { offer }) },
      recipient: { ...brief.recipient, ...(observations && { observations }) },
      preferences: { ...brief.preferences, ...(objective && { objective }) },
    },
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
  ],
  more: [
    { key: 'website', label: 'Their website' },
    { key: 'description', label: 'What the company does' },
    { key: 'challenges', label: 'Problems you know they have' },
    { key: 'relationship', label: 'How you know each other', hint: 'Leave empty if you don’t.' },
    { key: 'research', label: 'Everything else you found', long: true },
  ],
}

/** What helps most, in the form itself. The rest is in the dialog. */
export const QUESTIONS = { offer: 'What are you offering?', observations: 'Who is it for, and what do you know about them?', objective: 'What should they do next?' }

export const EMAIL_FIELDS = { tone: 'Tone', length: 'Length', language: 'Language', cta: 'What you ask them to do', instructions: 'Anything else the reviewers should know' }

const labels = ({ first, more }: { first: FieldInfo<string>[]; more: FieldInfo<string>[] }) => Object.fromEntries([...first, ...more].map(({ key, label }) => [key, label]))

const LABELS: Record<string, Record<string, string>> = {
  sender: { ...labels(senderFields), offer: QUESTIONS.offer },
  recipient: { ...labels(recipientFields), observations: QUESTIONS.observations },
  preferences: { ...EMAIL_FIELDS, objective: QUESTIONS.objective },
}

/** How much there is in the dialog, which the form itself doesn't show. */
export const detailsIn = ({ sender, recipient, preferences }: Brief): number =>
  [sender, recipient, preferences].flatMap((part) => Object.entries(part)).filter(([key, value]) => !(key in QUESTIONS) && value !== '' && value !== false).length

/** What is longer than the reviewers can read, said so the visitor can shorten it. Nothing is cut without them knowing. */
export function tooLong(mode: Mode, brief: Brief): string {
  const checked = briefSchema.safeParse(mode === 'write' ? { ...brief, email: {} } : brief)
  const issue = checked.error?.issues.find(({ code }) => code === 'too_big')
  if (issue?.code !== 'too_big') return ''
  const [part, key] = issue.path as [keyof Brief, string]
  const length = String((brief[part] as Record<string, unknown>)[key]).trim().length
  const what = part === 'email' ? (key === 'subject' ? 'Your subject' : 'Your email') : `“${LABELS[part]?.[key] ?? key}”`
  return `${what} is ${length.toLocaleString('en')} characters long. The reviewers can read ${issue.maximum.toLocaleString('en')}.`
}
