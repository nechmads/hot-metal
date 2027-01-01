import {
  briefSchema,
  type Brief,
  type CouncilResult,
  type Email,
  type ExpertResult,
  type Mode,
  type ReviewProgress,
  type ReviewState,
  type ReviewStatus,
  type SessionState,
  type SessionStatus,
  type SessionSummary,
  type Usage,
} from '../../shared/contract'
import { addUsage } from '../ai/models'
import { isAccountWorkspace } from './workspaces'

export const COUNCIL = 'council'
/** A session still working after this has lost its workflow. The workflow's own time limits end well before. */
const LOST_AFTER_MS = 30 * 60_000

export interface SessionRow {
  token: string
  workspace_id: string
  run_id: string
  parent_token: string | null
  mode: Mode
  status: SessionStatus
  brief: string
  wants_council: number
  score: number | null
  cost_micro_usd: number | null
  contact_email: string | null
  created_at: number
  finished_at: number | null
}

interface ReviewRow {
  reviewer: string
  status: ReviewStatus
  progress: string | null
  result: string | null
  score: number | null
  skill_version: string
  model: string
  input_tokens: number | null
  output_tokens: number | null
  cache_read_tokens: number | null
  cache_write_tokens: number | null
  cost_micro_usd: number | null
  started_at: number | null
  finished_at: number | null
}

export interface NewReview {
  reviewer: string
  skillVersion: string
  skillHash: string
  model: string
}

export interface NewSession {
  token: string
  workspaceId: string
  parentToken: string | null
  mode: Mode
  brief: Brief
  contactEmail: string | null
  runId: string
  requestHash: string
  /** The same for two requests that should be one session. */
  requestKey: string
  wantsCouncil: boolean
  reviews: NewReview[]
}

export async function insertSession(db: D1Database, session: NewSession): Promise<void> {
  const now = Date.now()
  await db.batch([
    db
      .prepare(
        `INSERT INTO sessions (token, workspace_id, run_id, parent_token, mode, brief, wants_council, contact_email, request_hash, request_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        session.token,
        session.workspaceId,
        session.runId,
        session.parentToken,
        session.mode,
        JSON.stringify(session.brief),
        session.wantsCouncil ? 1 : 0,
        session.contactEmail,
        session.requestHash,
        session.requestKey,
        now,
      ),
    ...session.reviews.map((review, position) =>
      db
        .prepare('INSERT INTO reviews (session_token, reviewer, position, skill_version, skill_hash, model) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(session.token, review.reviewer, position, review.skillVersion, review.skillHash, review.model),
    ),
    ...(session.mode === 'write' ? [] : [insertVersion(db, session.token, 'original', session.brief.email)]),
  ])
}

const insertVersion = (db: D1Database, token: string, source: string, email: Email) =>
  db
    .prepare(
      `INSERT INTO email_versions (id, session_token, source, subject, body, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (session_token, source) DO UPDATE SET subject = excluded.subject, body = excluded.body`,
    )
    .bind(crypto.randomUUID(), token, source, email.subject, email.body, Date.now())

export const findSession = (db: D1Database, token: string) => db.prepare('SELECT * FROM sessions WHERE token = ?').bind(token).first<SessionRow>()

/** The same request from the same browser a moment ago, so a double click doesn't start two. */
export async function findRepeat(db: D1Database, workspaceId: string, requestHash: string, since: number): Promise<string | null> {
  const row = await db
    .prepare("SELECT token FROM sessions WHERE workspace_id = ? AND request_hash = ? AND created_at > ? AND status != 'failed' ORDER BY created_at DESC LIMIT 1")
    .bind(workspaceId, requestHash, since)
    .first<{ token: string }>()
  return row?.token ?? null
}

export async function listSessions(db: D1Database, workspaceId: string): Promise<SessionSummary[]> {
  const { results } = await db
    .prepare('SELECT token, mode, status, brief, score, created_at FROM sessions WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50')
    .bind(workspaceId)
    .all<Pick<SessionRow, 'token' | 'mode' | 'status' | 'brief' | 'score' | 'created_at'>>()
  return results.map((row) => {
    const { email, recipient } = briefSchema.parse(JSON.parse(row.brief))
    return {
      token: row.token,
      mode: row.mode,
      status: row.status,
      subject: email.subject || email.body.slice(0, 60),
      recipient: [recipient.name, recipient.company].filter(Boolean).join(', '),
      score: row.score,
      createdAt: row.created_at,
    }
  })
}

export const removeSession = (db: D1Database, token: string) => db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run()

// ── While it runs ───────────────────────────────────────────────────────────────

/** False when there is nothing to do: it is done already (a step that is run again), or its session was deleted. */
export const startReview = async (db: D1Database, token: string, reviewer: string): Promise<boolean> =>
  (
    await db
      .prepare("UPDATE reviews SET status = 'working', progress = NULL, error = NULL, started_at = ? WHERE session_token = ? AND reviewer = ? AND status != 'done'")
      .bind(Date.now(), token, reviewer)
      .run()
  ).meta.changes > 0

export const saveProgress = (db: D1Database, token: string, reviewer: string, progress: ReviewProgress) =>
  db.prepare("UPDATE reviews SET progress = ? WHERE session_token = ? AND reviewer = ? AND status = 'working'").bind(JSON.stringify(progress), token, reviewer).run()

export async function finishReview(
  db: D1Database,
  token: string,
  reviewer: string,
  { result, usage }: { result: ExpertResult | CouncilResult; usage: Usage },
): Promise<void> {
  // Deleted while the model was writing.
  if ((await findSession(db, token)) === null) return
  const variant = 'testVariant' in result ? result.testVariant : null
  await db.batch([
    db
      .prepare(
        `UPDATE reviews SET status = 'done', progress = NULL, result = ?, score = ?, input_tokens = ?, output_tokens = ?, cache_read_tokens = ?,
           cache_write_tokens = ?, cost_micro_usd = ?, finished_at = ? WHERE session_token = ? AND reviewer = ?`,
      )
      .bind(
        JSON.stringify(result),
        result.score,
        usage.inputTokens,
        usage.outputTokens,
        usage.cacheReadTokens,
        usage.cacheWriteTokens,
        usage.costMicroUsd,
        Date.now(),
        token,
        reviewer,
      ),
    ...(result.email === null ? [] : [insertVersion(db, token, reviewer, result.email)]),
    ...(variant === null ? [] : [insertVersion(db, token, 'council_test', variant.email)]),
  ])
}

/** `error` is for us: it is never sent to the page. */
export const failReview = (db: D1Database, token: string, reviewer: string, error: string) =>
  db
    .prepare("UPDATE reviews SET status = 'failed', progress = NULL, error = ?, finished_at = ? WHERE session_token = ? AND reviewer = ? AND status != 'done'")
    .bind(error.slice(0, 500), Date.now(), token, reviewer)
    .run()

export async function finishedReviews(db: D1Database, token: string): Promise<{ done: { reviewer: string; result: ExpertResult }[]; failed: string[] }> {
  const { results } = await db
    .prepare('SELECT reviewer, status, result FROM reviews WHERE session_token = ? AND reviewer != ? ORDER BY position')
    .bind(token, COUNCIL)
    .all<Pick<ReviewRow, 'reviewer' | 'status' | 'result'>>()
  return {
    done: results.filter((row) => row.status === 'done').map((row) => ({ reviewer: row.reviewer, result: JSON.parse(row.result!) as ExpertResult })),
    failed: results.filter((row) => row.status !== 'done').map((row) => row.reviewer),
  }
}

export async function finishSession(db: D1Database, token: string, status: 'done' | 'failed', score: number | null): Promise<void> {
  await db
    .prepare(
      `UPDATE sessions SET status = ?1, score = ?2, finished_at = ?3, request_key = CASE WHEN ?1 = 'failed' THEN NULL ELSE request_key END,
         cost_micro_usd = (SELECT spent_micro_usd FROM runs WHERE runs.id = sessions.run_id) WHERE token = ?4`,
    )
    .bind(status, score, Date.now(), token)
    .run()
}

// ── Reading it ──────────────────────────────────────────────────────────────────

const noProgress: ReviewProgress = { rules: [], findings: [] }

function readReview<T>(row: ReviewRow, lost: boolean, showUsage: boolean): ReviewState<T> {
  return {
    reviewer: row.reviewer,
    status: lost && row.status !== 'done' ? 'failed' : row.status,
    progress: row.progress === null ? noProgress : (JSON.parse(row.progress) as ReviewProgress),
    result: row.result === null ? null : (JSON.parse(row.result) as T),
    skillVersion: row.skill_version,
    model: row.model,
    durationMs: row.started_at === null || row.finished_at === null ? null : row.finished_at - row.started_at,
    usage: showUsage ? readUsage(row) : null,
  }
}

const readUsage = (row: ReviewRow): Usage | null =>
  row.input_tokens === null
    ? null
    : {
        inputTokens: row.input_tokens,
        outputTokens: row.output_tokens ?? 0,
        cacheReadTokens: row.cache_read_tokens ?? 0,
        cacheWriteTokens: row.cache_write_tokens ?? 0,
        costMicroUsd: row.cost_micro_usd,
      }

export async function readSession(db: D1Database, token: string, viewer: { id: string; owner: boolean } | null): Promise<SessionState | null> {
  const session = await findSession(db, token)
  if (session === null) return null
  const mine = viewer?.id === session.workspace_id
  const showUsage = mine && viewer?.owner === true
  const [own, parent, fromAccount] = await Promise.all([
    db.prepare('SELECT * FROM reviews WHERE session_token = ? ORDER BY position').bind(token).all<ReviewRow>(),
    session.parent_token === null ? null : readScores(db, session.parent_token),
    isAccountWorkspace(db, session.workspace_id),
  ])
  const brief = briefSchema.parse(JSON.parse(session.brief))
  const lost = session.status === 'working' && Date.now() - session.created_at > LOST_AFTER_MS
  const tokens = addUsage(own.results.map(readUsage))
  const council = own.results.find((row) => row.reviewer === COUNCIL)
  return {
    token,
    mode: session.mode,
    status: lost ? 'failed' : session.status,
    // An assistant may have passed private notes that its user never saw here, so the link shows the email without them.
    brief: fromAccount && !mine ? briefSchema.parse({ email: brief.email }) : brief,
    council: council === undefined ? null : readReview<CouncilResult>(council, lost, showUsage),
    reviews: own.results.filter((row) => row.reviewer !== COUNCIL).map((row) => readReview<ExpertResult>(row, lost, showUsage)),
    score: session.score,
    createdAt: session.created_at,
    finishedAt: session.finished_at,
    // Having a token is the permission to read: a link to this version must not open the one before it.
    before: parent === null ? null : { ...parent, token: mine ? session.parent_token : null },
    mine,
    // The cost includes calls that failed, so it can be more than the reviews' own together.
    usage: showUsage && tokens !== null ? { ...tokens, costMicroUsd: session.cost_micro_usd } : null,
  }
}

async function readScores(db: D1Database, token: string): Promise<Omit<NonNullable<SessionState['before']>, 'token'> | null> {
  const [session, { results }] = await Promise.all([
    findSession(db, token),
    db.prepare('SELECT reviewer, score FROM reviews WHERE session_token = ? AND reviewer != ? ORDER BY position').bind(token, COUNCIL).all<{ reviewer: string; score: number | null }>(),
  ])
  return session === null ? null : { score: session.score, reviews: results }
}
