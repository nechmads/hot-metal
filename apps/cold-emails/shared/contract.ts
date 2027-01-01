/** What the page and the Worker say to each other. Imported by both, so it holds no secrets and no server code. */
import { z } from 'zod'

export const LIMITS = {
  subject: 300,
  body: 6_000,
  field: 1_500,
  longField: 4_000,
  /** Everything in a brief together. */
  brief: 20_000,
  email: 254,
  profileLabel: 80,
  profiles: 30,
} as const

const field = z.string().trim().max(LIMITS.field).default('')
const longField = z.string().trim().max(LIMITS.longField).default('')

export const senderSchema = z.object({
  name: field,
  company: field,
  website: field,
  description: field,
  offer: longField,
  differentiators: field,
  credentials: field,
  proof: longField,
  story: longField,
})

export const recipientSchema = z.object({
  name: field,
  role: field,
  company: field,
  website: field,
  description: field,
  challenges: field,
  observations: longField,
  research: longField,
  relationship: field,
})

export const TOUCHES = ['', 'first', 'follow_up', 'reply'] as const

export const preferencesSchema = z.object({
  objective: field,
  cta: field,
  tone: field,
  language: field,
  length: field,
  touch: z.enum(TOUCHES).default(''),
  instructions: longField,
  wantVariant: z.boolean().default(false),
})

export const emailSchema = z.object({
  subject: z.string().trim().max(LIMITS.subject).default(''),
  body: z.string().trim().max(LIMITS.body).default(''),
})

export const MODES = ['review', 'rewrite', 'write'] as const
export type Mode = (typeof MODES)[number]

const empty = <T extends z.ZodType>(schema: T) => schema.default(() => schema.parse({}) as never)

export const briefSchema = z.object({
  email: empty(emailSchema),
  sender: empty(senderSchema),
  recipient: empty(recipientSchema),
  preferences: empty(preferencesSchema),
})

export const startSchema = z.object({
  mode: z.enum(MODES),
  reviewers: z.array(z.string().max(40)).min(1).max(12),
  /** Whether the Council reads the reviews afterwards. */
  council: z.boolean().default(true),
  brief: briefSchema,
  contactEmail: z.email().max(LIMITS.email).optional(),
  /** The session this is a new version of, for before and after. */
  parent: z.string().max(64).optional(),
})

export const profileSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('sender'), label: z.string().trim().min(1).max(LIMITS.profileLabel), data: senderSchema }),
  z.object({ kind: z.literal('recipient'), label: z.string().trim().min(1).max(LIMITS.profileLabel), data: recipientSchema }),
])

export type Email = z.infer<typeof emailSchema>
export type Sender = z.infer<typeof senderSchema>
export type Recipient = z.infer<typeof recipientSchema>
export type Preferences = z.infer<typeof preferencesSchema>
export type Brief = z.infer<typeof briefSchema>
export type StartRequest = z.input<typeof startSchema>
export type ProfileInput = z.infer<typeof profileSchema>
export type Profile = ProfileInput & { id: string; updatedAt: number }

export const RULE_STATUSES = ['pass', 'partial', 'fail', 'unknown', 'not_applicable'] as const
export type RuleStatus = (typeof RULE_STATUSES)[number]
export type Level = 'high' | 'medium' | 'low'

/** A rule as its skill file states it. */
export interface Rule {
  id: string
  weight: Level
  grounding: string
  title: string
  instruction: string
  sources: string[]
}

export interface Source {
  id: string
  title: string
  url: string
}

export interface Coverage {
  assessed: number
  total: number
  /** Under 60% of the rules could be assessed. */
  provisional: boolean
}

export interface RuleResult {
  ruleId: string
  status: RuleStatus
  note: string
}

/** What to do with the quoted words: put others in their place, take them out, or first find a fact only the sender has. */
export const ACTIONS = ['replace', 'cut', 'ask'] as const
export type Action = (typeof ACTIONS)[number]

export interface Finding {
  ruleId: string
  severity: Level
  /** Word for word in the email it is about, or empty. */
  excerpt: string
  reason: string
  suggestion: string
  action: Action
  replacement: string
}

export interface ExpertResult {
  assessment: string
  score: number | null
  coverage: Coverage
  ruleResults: RuleResult[]
  strengths: string[]
  findings: Finding[]
  missingContext: string[]
  assumptions: string[]
  criticalFlags: string[]
  email: Email | null
  /** Why this angle, in write and rewrite modes. */
  approach: string
  alternatives: { subject: string; hypothesis: string }[]
}

export interface PriorityChange {
  priority: Level
  title: string
  excerpt: string
  reason: string
  suggestion: string
  action: Action
  replacement: string
  ruleIds: string[]
}

export interface CouncilResult {
  verdict: string
  changeLevel: 'none' | 'light' | 'substantial'
  /** The plain average of the reviewers' scores. */
  score: number | null
  strengths: string[]
  priorityChanges: PriorityChange[]
  tradeoffs: { issue: string; positions: { reviewer: string; view: string }[]; decision: string; reason: string }[]
  criticalFlags: string[]
  missingContext: string[]
  email: Email | null
  changesExplained: { change: string; why: string }[]
  alternativeSubjects: string[]
  testVariant: { email: Email; changed: string; hypothesis: string } | null
  verifyBeforeSending: string[]
}

export interface Usage {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** Null when the model has no price configured. */
  costMicroUsd: number | null
}

export type ReviewStatus = 'waiting' | 'working' | 'done' | 'failed'

/** What has come in from a reviewer who is still working. */
export interface ReviewProgress {
  rules: { ruleId: string; status: RuleStatus }[]
  findings: { ruleId: string; excerpt: string; severity: Level }[]
}

export interface ReviewState<T> {
  reviewer: string
  status: ReviewStatus
  progress: ReviewProgress
  result: T | null
  skillVersion: string
  model: string
  durationMs: number | null
  usage: Usage | null
}

export type SessionStatus = 'working' | 'done' | 'failed'

export interface SessionState {
  token: string
  mode: Mode
  status: SessionStatus
  brief: Brief
  council: ReviewState<CouncilResult> | null
  reviews: ReviewState<ExpertResult>[]
  score: number | null
  createdAt: number
  finishedAt: number | null
  /** What it scored before, when this is a new version of an earlier email. Its token is its author's only. */
  before: { token: string | null; score: number | null; reviews: { reviewer: string; score: number | null }[] } | null
  /** Started from this browser, so it can be deleted from it. */
  mine: boolean
  /** Shown to the owner only. */
  usage: Usage | null
}

export interface SessionSummary {
  token: string
  mode: Mode
  status: SessionStatus
  subject: string
  recipient: string
  score: number | null
  createdAt: number
}

export interface Me {
  /** Where this browser's results go. Shown so that a typo can be put right. */
  contactEmail: string | null
  owner: boolean
  sessions: SessionSummary[]
  profiles: Profile[]
}

export interface ReviewerInfo {
  id: string
  name: string
  plate: string
  lens: string
  ink: string
}

export interface SkillInfo {
  id: string
  title: string
  version: string
  markdown: string
  rules: Rule[]
  sources: Source[]
}

export interface ApiError {
  error: string
  code: string
}
