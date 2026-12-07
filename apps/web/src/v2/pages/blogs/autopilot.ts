import type { AutoPublishMode, Idea, PublicationConfig, ScoutSchedule, Session, Topic } from '@/lib/types'

/** The Autopilot settings the page saves. */
export type AutopilotChanges = Partial<
  Pick<PublicationConfig, 'scoutEnabled' | 'scoutSchedule' | 'autoPublishMode' | 'cadencePostsPerWeek' | 'timezone'>
>

/**
 * How often Autopilot looks, as the writer picks it. Each one maps onto a
 * stored schedule shape (`daily`, `every_n_days`, `times_per_day`); there are
 * no weekday schedules on the server, so none are offered.
 */
export interface Frequency {
  key: string
  label: string
  /** Several looks a day: only some plans allow it, and it has no hour. */
  perDay: boolean
}

const EVERY_N = [2, 3, 4, 5, 6, 7]
const TIMES = [2, 3, 4, 5, 6]

export const FREQUENCIES: readonly Frequency[] = [
  { key: 'daily', label: 'Every day', perDay: false },
  ...EVERY_N.map((n) => ({ key: `every-${n}`, label: n === 7 ? 'Every week' : `Every ${n} days`, perDay: false })),
  ...TIMES.map((n) => ({ key: `times-${n}`, label: n === 2 ? 'Twice a day' : `${n} times a day`, perDay: true })),
]

/** Topics offered before the writer has their own. */
export const TOPIC_SUGGEST = [
  'AI tools',
  'Startups',
  'Software engineering',
  'Productivity',
  'Leadership',
  'Design',
  'Marketing',
  'Personal finance',
]
/** The longest topic name v2 lets a writer type (the server has no limit). */
export const TOPIC_MAX = 60

/** The hour Autopilot looks at when the schedule had none (it ran several times a day). */
export const DEFAULT_HOUR = 8

export function frequencyOf(schedule: ScoutSchedule): Frequency {
  const key =
    schedule.type === 'daily' ? 'daily'
    : schedule.type === 'every_n_days' ? (schedule.days <= 1 ? 'daily' : `every-${schedule.days}`)
    : `times-${schedule.count}`
  // A shape stored by classic that v2 doesn't list (every 10 days, 8 times a day) keeps its own label.
  return (
    FREQUENCIES.find((f) => f.key === key) ?? {
      key,
      label: schedule.type === 'times_per_day' ? `${schedule.count} times a day` : `Every ${(schedule as { days: number }).days} days`,
      perDay: schedule.type === 'times_per_day',
    }
  )
}

/** The hour a schedule looks at, if it has one. */
export function hourOf(schedule: ScoutSchedule): number | null {
  return schedule.type === 'times_per_day' ? null : schedule.hour
}

/** The schedule with a new frequency, keeping its hour where it has one. */
export function withFrequency(schedule: ScoutSchedule, key: string): ScoutSchedule {
  const hour = hourOf(schedule) ?? DEFAULT_HOUR
  if (key === 'daily') return { type: 'daily', hour }
  const [kind, n] = key.split('-')
  const count = Number(n)
  if (kind === 'every') return { type: 'every_n_days', days: count, hour }
  return { type: 'times_per_day', count }
}

/** The schedule looking at another hour (a schedule without one is left alone). */
export function withHour(schedule: ScoutSchedule, hour: number): ScoutSchedule {
  return schedule.type === 'times_per_day' ? schedule : { ...schedule, hour }
}

/** "8:00 AM", or "08:00" where the writer's locale uses a 24-hour clock. */
export function hourLabel(hour: number): string {
  return new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export const MODES: readonly { mode: AutoPublishMode; phrase: string; short: string }[] = [
  { mode: 'ideas-only', phrase: 'suggest them to me', short: 'Suggests ideas' },
  { mode: 'draft', phrase: 'write a draft for my review', short: 'Writes drafts for you to review' },
  { mode: 'full-auto', phrase: 'write and publish them', short: 'Writes and publishes' },
]

export function modeOf(mode: AutoPublishMode) {
  return MODES.find((m) => m.mode === mode) ?? MODES[0]
}

/**
 * What a saved Autopilot change reports to analytics: turning it on or off
 * (`toggled`), and a change to when or how it works (`schedule`, described by
 * the blog's schedule and mode after the change). Null for neither.
 */
export function autopilotReport(
  after: Pick<PublicationConfig, 'scoutSchedule' | 'autoPublishMode'>,
  changes: AutopilotChanges,
): { toggled: boolean | null; schedule: { scheduleType: string; publishMode: string } | null } {
  const timing =
    changes.scoutSchedule !== undefined ||
    changes.autoPublishMode !== undefined ||
    changes.cadencePostsPerWeek !== undefined ||
    changes.timezone !== undefined
  return {
    toggled: changes.scoutEnabled ?? null,
    schedule: timing ? { scheduleType: after.scoutSchedule?.type ?? 'daily', publishMode: after.autoPublishMode } : null,
  }
}

/** "AI tools +2", or a prompt to pick some. */
export function topicsLabel(topics: readonly Topic[]): string {
  const on = topics.filter((t) => t.isActive)
  if (!on.length) return 'pick topics'
  return on.length === 1 ? on[0].name : `${on[0].name} +${on.length - 1}`
}

/** "up to 3 a week" */
export function cadenceLabel(perWeek: number): string {
  return `up to ${perWeek} a week`
}

/** The most stories a week a plan lets Autopilot write (unlimited shows as 14, as in classic). */
export function cadenceMax(limit: number): number {
  return limit < 0 ? 14 : limit
}

export type LatelyItem =
  | { kind: 'draft'; at: number; session: Session }
  | { kind: 'ideas'; at: number; count: number }

/**
 * What Autopilot did lately for one blog, newest first, from what the app
 * already has: drafts waiting for review (`readyAt`) and the new ideas it
 * found, one entry per day. There is no record of runs, so a run that found
 * nothing doesn't show.
 */
export function lately(
  publicationId: string,
  sessions: readonly Session[] | undefined,
  ideas: readonly Idea[] | undefined,
  limit = 5,
): LatelyItem[] {
  const drafts: LatelyItem[] = (sessions ?? [])
    .filter((s) => s.publicationId === publicationId && s.readyAt != null)
    .map((s) => ({ kind: 'draft', at: s.readyAt!, session: s }))
  // One entry per day, in the writer's own time zone.
  const byDay = new Map<string, { at: number; count: number }>()
  for (const idea of ideas ?? []) {
    if (idea.publicationId !== publicationId) continue
    const day = new Date(idea.createdAt * 1000).toDateString()
    const seen = byDay.get(day)
    byDay.set(day, { at: Math.max(seen?.at ?? 0, idea.createdAt), count: (seen?.count ?? 0) + 1 })
  }
  const found: LatelyItem[] = [...byDay.values()].map((d) => ({ kind: 'ideas', at: d.at, count: d.count }))
  return [...drafts, ...found].sort((a, b) => b.at - a.at).slice(0, limit)
}
