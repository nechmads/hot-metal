import { describe, expect, it } from 'vitest'
import type { Idea, ScoutSchedule, Session, Topic, WritingStyle } from '../src/lib/types'
import {
  autopilotReport,
  cadenceMax,
  frequencyOf,
  hourOf,
  lately,
  modeOf,
  topicsLabel,
  withFrequency,
  withHour,
} from '../src/v2/pages/blogs/autopilot'
import { blogUrl, hostOf, sampleQuote, splitStyles, traitsOf } from '../src/v2/pages/voice/voice'
import { upcomingAt } from '../src/v2/lib/time'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime() / 1000

describe('Autopilot schedule', () => {
  it('names each stored shape', () => {
    expect(frequencyOf({ type: 'daily', hour: 8 }).label).toBe('Every day')
    expect(frequencyOf({ type: 'every_n_days', days: 3, hour: 8 }).label).toBe('Every 3 days')
    expect(frequencyOf({ type: 'every_n_days', days: 7, hour: 8 }).label).toBe('Every week')
    expect(frequencyOf({ type: 'every_n_days', days: 1, hour: 8 }).key).toBe('daily')
    expect(frequencyOf({ type: 'times_per_day', count: 2 })).toMatchObject({ label: 'Twice a day', perDay: true })
  })

  it('keeps a label for shapes v2 does not offer', () => {
    expect(frequencyOf({ type: 'every_n_days', days: 10, hour: 8 })).toMatchObject({ key: 'every-10', label: 'Every 10 days', perDay: false })
    expect(frequencyOf({ type: 'times_per_day', count: 8 })).toMatchObject({ label: '8 times a day', perDay: true })
  })

  it('changes frequency and keeps the hour', () => {
    expect(withFrequency({ type: 'daily', hour: 17 }, 'every-3')).toEqual({ type: 'every_n_days', days: 3, hour: 17 })
    expect(withFrequency({ type: 'every_n_days', days: 3, hour: 17 }, 'daily')).toEqual({ type: 'daily', hour: 17 })
    expect(withFrequency({ type: 'daily', hour: 17 }, 'times-4')).toEqual({ type: 'times_per_day', count: 4 })
    // Several times a day has no hour, so coming back uses the default.
    expect(withFrequency({ type: 'times_per_day', count: 4 }, 'daily')).toEqual({ type: 'daily', hour: 8 })
  })

  it('changes the hour only where there is one', () => {
    expect(withHour({ type: 'every_n_days', days: 2, hour: 8 }, 20)).toEqual({ type: 'every_n_days', days: 2, hour: 20 })
    expect(withHour({ type: 'times_per_day', count: 3 }, 20)).toEqual({ type: 'times_per_day', count: 3 })
    expect(hourOf({ type: 'times_per_day', count: 3 })).toBeNull()
  })

  it('falls back to suggesting ideas for an unknown mode', () => {
    expect(modeOf('full-auto').phrase).toBe('write and publish them')
    expect(modeOf('nope' as never).mode).toBe('ideas-only')
  })

  it('shows unlimited cadence as 14', () => {
    expect(cadenceMax(-1)).toBe(14)
    expect(cadenceMax(3)).toBe(3)
  })
})

describe('autopilotReport', () => {
  const after = { scoutSchedule: { type: 'every_n_days' as const, days: 3, hour: 8 }, autoPublishMode: 'draft' as const }

  it('reports the switch on its own', () => {
    expect(autopilotReport(after, { scoutEnabled: false })).toEqual({ toggled: false, schedule: null })
    expect(autopilotReport(after, { scoutEnabled: true })).toEqual({ toggled: true, schedule: null })
  })

  it('reports any timing or mode change with the schedule after it', () => {
    const schedule = { scheduleType: 'every_n_days', publishMode: 'draft' }
    expect(autopilotReport(after, { scoutSchedule: after.scoutSchedule })).toEqual({ toggled: null, schedule })
    expect(autopilotReport(after, { autoPublishMode: 'draft' })).toEqual({ toggled: null, schedule })
    expect(autopilotReport(after, { cadencePostsPerWeek: 3 })).toEqual({ toggled: null, schedule })
    expect(autopilotReport(after, { timezone: 'Europe/London' })).toEqual({ toggled: null, schedule })
  })

  it('falls back to a daily schedule when the blog has none', () => {
    // The Autopilot page defaults a missing schedule, so the report does too.
    const none = null as unknown as ScoutSchedule
    expect(autopilotReport({ scoutSchedule: none, autoPublishMode: 'ideas-only' }, { autoPublishMode: 'ideas-only' }).schedule).toEqual({
      scheduleType: 'daily',
      publishMode: 'ideas-only',
    })
  })

  it('reports nothing for an empty change', () => {
    expect(autopilotReport(after, {})).toEqual({ toggled: null, schedule: null })
  })
})

describe('topicsLabel', () => {
  const topic = (name: string, isActive = true) => ({ id: name, name, isActive }) as Topic
  it('names the first active topic and counts the rest', () => {
    expect(topicsLabel([])).toBe('pick topics')
    expect(topicsLabel([topic('AI', false)])).toBe('pick topics')
    expect(topicsLabel([topic('AI')])).toBe('AI')
    expect(topicsLabel([topic('Off', false), topic('AI'), topic('Design'), topic('Startups')])).toBe('AI +2')
  })
})

describe('lately', () => {
  const draft = (id: string, readyAt: number | null, publicationId = 'p1') => ({ id, publicationId, readyAt }) as Session
  const idea = (id: string, createdAt: number, publicationId = 'p1') => ({ id, publicationId, createdAt }) as Idea

  it('merges drafts with ideas grouped per day, newest first, for one blog', () => {
    const items = lately(
      'p1',
      [draft('d1', at(2026, 11, 4, 9)), draft('d2', null), draft('other', at(2026, 11, 5), 'p2')],
      [idea('i1', at(2026, 11, 3, 8)), idea('i2', at(2026, 11, 3, 18)), idea('i3', at(2026, 11, 5, 7)), idea('x', at(2026, 11, 5), 'p2')],
    )
    expect(items.map((i) => (i.kind === 'draft' ? `draft ${i.session.id}` : `ideas ${i.count}`))).toEqual([
      'ideas 1',
      'draft d1',
      'ideas 2',
    ])
    // A day's entry sits at its newest idea.
    expect(items[2].at).toBe(at(2026, 11, 3, 18))
  })

  it('handles missing lists and the limit', () => {
    expect(lately('p1', undefined, undefined)).toEqual([])
    const ideas = [1, 2, 3, 4, 5, 6, 7].map((d) => idea(`i${d}`, at(2026, 10, d)))
    expect(lately('p1', [], ideas, 3).map((i) => i.at)).toEqual([at(2026, 10, 7), at(2026, 10, 6), at(2026, 10, 5)])
  })
})

describe('upcomingAt', () => {
  // 03:00 UTC on Dec 5 is still Dec 4 in New York.
  const now = new Date('2026-12-05T03:00:00Z')
  const next = Date.parse('2026-12-05T13:00:00Z') / 1000

  it('counts days in the blog’s time zone', () => {
    expect(upcomingAt(next, now, 'America/New_York')).toMatch(/^tomorrow at 0?8:00/)
    expect(upcomingAt(next, now, 'UTC')).toMatch(/^today at (1:00|13:00)/)
  })

  it('names the weekday within a week and the date after', () => {
    expect(upcomingAt(Date.parse('2026-12-08T13:00:00Z') / 1000, now, 'UTC')).toMatch(/^Tuesday at/)
    expect(upcomingAt(Date.parse('2026-12-20T13:00:00Z') / 1000, now, 'UTC')).toMatch(/^Dec 20 at/)
  })
})

describe('voice helpers', () => {
  it('turns what was typed into a blog address', () => {
    expect(blogUrl('  myblog.com ')).toBe('https://myblog.com/')
    expect(blogUrl('http://myblog.com/posts')).toBe('http://myblog.com/posts')
    expect(blogUrl('localhost')).toBeNull()
    expect(blogUrl('not a url')).toBeNull()
    expect(blogUrl('')).toBeNull()
  })

  it('shows the host without www', () => {
    expect(hostOf('https://www.myblog.com/a')).toBe('myblog.com')
    expect(hostOf(null)).toBeNull()
    expect(hostOf('nope')).toBeNull()
  })

  it('quotes whole sentences that fit', () => {
    expect(sampleQuote('  One.  Two!   Three? ', 12)).toBe('One. Two!')
    expect(sampleQuote('First sentence. Second one is here.', 20)).toBe('First sentence.')
    expect(sampleQuote('a'.repeat(200), 50)).toHaveLength(50)
    expect(sampleQuote('a'.repeat(200), 50)!.endsWith('…')).toBe(true)
    expect(sampleQuote('   ')).toBeNull()
    expect(sampleQuote(null)).toBeNull()
  })

  it('picks a few short, distinct traits', () => {
    const traits = traitsOf({
      voice: { personality_traits: ['direct', 'Direct', 'warm', 'x'.repeat(60)] },
      sentence_patterns: { notable_patterns: ['short openings', 'questions', 'lists'] },
    })
    expect(traits).toEqual(['Direct', 'Warm', 'Short openings', 'Questions'])
    expect(traitsOf({})).toEqual([])
  })

  it('puts the writer’s voices first, newest first', () => {
    const style = (id: string, isPrebuilt: boolean, createdAt: number) => ({ id, isPrebuilt, createdAt }) as WritingStyle
    const { own, builtIn } = splitStyles([style('b2', true, 2), style('o1', false, 1), style('b1', true, 1), style('o2', false, 5)])
    expect(own.map((s) => s.id)).toEqual(['o2', 'o1'])
    expect(builtIn.map((s) => s.id)).toEqual(['b1', 'b2'])
  })
})
