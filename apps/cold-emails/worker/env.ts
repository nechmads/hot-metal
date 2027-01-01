import type { ModelEnv } from './ai/models'

/** What the notifications service does for us (services/notifications/src/service.ts). */
export interface Notifications {
  sendColdEmailCouncilNotification(params: { email: string; url: string; score: number | null; finished: boolean }): Promise<void>
}

export interface Env extends ModelEnv {
  DB: D1Database
  ASSETS: Fetcher
  COUNCIL: Workflow<{ token: string }>
  /** Absent in local development unless the service runs too. */
  NOTIFICATIONS?: Notifications
  PUBLIC_URL: string
  DAILY_SESSIONS_PER_VISITOR: string
  DAILY_SESSIONS_PER_EMAIL: string
  /** For a Hot Metal user, through the API or an assistant. */
  DAILY_SESSIONS_PER_ACCOUNT: string
  DAILY_SESSIONS: string
  DAILY_BUDGET_USD: string
  /** Turns a browser into the owner's. Without it nobody can. */
  OWNER_KEY?: string
  LEADS_SPREADSHEET_ID?: string
  GOOGLE_SERVICE_ACCOUNT_EMAIL?: string
  GOOGLE_PRIVATE_KEY?: string
  AXIOM_TOKEN?: string
  AXIOM_DATASET?: string
}
