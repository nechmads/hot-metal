/** What apps/cold-emails does for the Hot Metal app, over a service binding. Both sides import it, so they can't drift apart. */

export interface ColdEmailRequest {
  /** The Hot Metal user asking. Only they can read the review back. */
  accountId: string
  subject?: string
  body: string
  /** Also write a better version: one by each reviewer, and the Council's. */
  rewrite?: boolean
  /** What the sender offers. */
  offer?: string
  aboutRecipient?: string
  /** What the email should lead to. */
  goal?: string
  emailType?: 'first' | 'follow_up' | 'reply'
  /** Anything to keep, avoid or respect. */
  instructions?: string
}

export type ColdEmailStarted = { ok: true; reviewId: string; url: string } | { ok: false; reason: 'invalid' | 'too_long' | 'daily_limit' | 'busy'; message: string }

export interface ColdEmailText {
  subject: string
  body: string
}

/** `replace` the excerpt, `cut` it, or `ask` the sender for a fact that only they have. */
type Action = 'replace' | 'cut' | 'ask'
type Level = 'high' | 'medium' | 'low'
type Status = 'waiting' | 'working' | 'done' | 'failed'

export interface ColdEmailReviewerResult {
  assessment: string
  strengths: string[]
  findings: { severity: Level; excerpt: string; reason: string; suggestion: string; action: Action; replacement: string }[]
  missingContext: string[]
  criticalFlags: string[]
  /** Null unless a rewrite was asked for. */
  rewrite: (ColdEmailText & { approach: string; assumptions: string[] }) | null
}

export interface ColdEmailCouncilResult {
  verdict: string
  changeLevel: 'none' | 'light' | 'substantial'
  strengths: string[]
  priorityChanges: { priority: Level; title: string; excerpt: string; reason: string; suggestion: string; action: Action; replacement: string }[]
  /** Where the reviewers disagreed, and what the Council decided. */
  tradeoffs: { issue: string; positions: { reviewer: string; view: string }[]; decision: string; reason: string }[]
  missingContext: string[]
  criticalFlags: string[]
  alternativeSubjects: string[]
  verifyBeforeSending: string[]
  /** Null unless a rewrite was asked for. */
  rewrite: (ColdEmailText & { changes: { change: string; why: string }[] }) | null
}

export interface ColdEmailReview {
  reviewId: string
  status: 'working' | 'done' | 'failed'
  /** The email and the same result as a page. Anyone with the link can read it. */
  url: string
  /** 0 to 100 against the rulebooks: the plain average of the reviewers' scores. Not a predicted reply rate. */
  score: number | null
  /** `result` stays null until the whole review is finished, and for whoever failed. */
  council: { status: Status; result: ColdEmailCouncilResult | null }
  reviewers: { id: string; name: string; lens: string; status: Status; score: number | null; result: ColdEmailReviewerResult | null }[]
}

export interface ColdEmailCouncil {
  startReview(request: ColdEmailRequest): Promise<ColdEmailStarted>
  /** Null when there is no such review, or it is someone else's. */
  readReview(accountId: string, reviewId: string): Promise<ColdEmailReview | null>
}
