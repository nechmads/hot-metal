import { useState } from 'react'
import { Rv } from '../Rv'
import { Check } from '../icons'

type Mode = 'ideas' | 'review' | 'publish'
type Schedule = 'several' | 'daily' | 'few' | 'weekly'
type Badge = 'idea' | 'rev' | 'pub' | 'sc'

const MODES: Array<{ value: Mode; label: string }> = [
  { value: 'ideas', label: 'Suggest ideas to me' },
  { value: 'review', label: 'Draft for my review' },
  { value: 'publish', label: 'Write and publish' },
]

const SCHEDULES: Array<{ value: Schedule; label: string }> = [
  { value: 'several', label: 'Several times a day' },
  { value: 'daily', label: 'Every day' },
  { value: 'few', label: 'Every few days' },
  { value: 'weekly', label: 'Weekly' },
]

/** What each row says under each mode. */
const STATUS: Record<Mode, Array<[string, Badge]>> = {
  ideas: [['New idea', 'idea'], ['New idea', 'idea'], ['Scouting', 'sc']],
  review: [['Ready for review', 'rev'], ['Ready for review', 'rev'], ['Drafting', 'sc']],
  publish: [['Published', 'pub'], ['Published', 'pub'], ['Drafting', 'sc']],
}

/** Dots per weekday and the three rows' dates under each schedule. */
const SCHEDULE: Record<Schedule, { days: number[]; when: [string, string, string] }> = {
  several: { days: [3, 3, 3, 3, 3, 3, 3], when: ['9 am', '1 pm', '5 pm'] },
  daily: { days: [1, 1, 1, 1, 1, 1, 1], when: ['Mon', 'Tue', 'Wed'] },
  few: { days: [1, 0, 0, 1, 0, 0, 1], when: ['Mon', 'Thu', 'Sun'] },
  weekly: { days: [1, 0, 0, 0, 0, 0, 0], when: ['Last Mon', 'This Mon', 'Next Mon'] },
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const TODAY = 2
const TITLES = ['The customer who told me no', 'Why $9 felt safer than $29', 'Three emails I send every new customer']

function Segmented<T extends string>({ legend, name, options, value, alt, onChange }: {
  legend: string
  name: string
  options: Array<{ value: T; label: string }>
  value: T
  alt?: boolean
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="opt">
      <legend>{legend}</legend>
      <div className={alt ? 'seg alt' : 'seg'}>
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** "Blog with consistency": the Autopilot card, where the mode and schedule rewrite the week. */
export function Autopilot() {
  const [mode, setMode] = useState<Mode>('review')
  const [schedule, setSchedule] = useState<Schedule>('few')
  // Each change remounts the rows so they slide in again; the first render stays still.
  const [flash, setFlash] = useState(0)
  const status = STATUS[mode]
  const plan = SCHEDULE[schedule]

  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setFlash((n) => n + 1)
  }

  return (
    <section className="sec" id="consistency" aria-labelledby="cons-h">
      <div className="wrap split flip">
        <Rv className="txt">
          <h2 id="cons-h">Blog with consistency.</h2>
          <p className="ans">Pick your topics and how often you want to post. Hot Metal finds the ideas, researches them and drafts on schedule, so your blog never goes quiet.</p>
        </Rv>
        <Rv className="surf cons" id="cons">
          <div className="cons-top"><span className="sw" aria-hidden="true" /><b>Autopilot</b></div>
          <Segmented legend="What it does" name="mode" options={MODES} value={mode} onChange={change(setMode)} />
          <Segmented legend="How often" name="sched" options={SCHEDULES} value={schedule} alt onChange={change(setSchedule)} />
          <div className="week" id="week" aria-hidden="true">
            {DAYS.map((d, i) => (
              <span key={d} className={i === TODAY ? 'today' : undefined}>
                {d}
                <em>{Array.from({ length: plan.days[i] }, (_, k) => <i key={k} />)}</em>
              </span>
            ))}
          </div>
          <ul className={flash ? 'ideas flash' : 'ideas'} id="consRows" key={flash}>
            {TITLES.map((title, i) => {
              const [label, badge] = status[i]
              return (
                <li key={title}>
                  <span className="d">{plan.when[i]}</span>
                  <b>{title}</b>
                  <span className={`badge ${badge}`}>
                    {badge === 'sc' ? <span className="spin" aria-hidden="true" /> : null}
                    {badge === 'pub' ? <Check /> : null}
                    {label}
                  </span>
                </li>
              )
            })}
          </ul>
        </Rv>
      </div>
    </section>
  )
}
