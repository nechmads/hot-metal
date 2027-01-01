import type { Level, Rule, Source } from '../../shared/contract'

/** A skill file, with the parts the app needs read out of it. The file stays the only place its rules are written. */
export interface Skill {
  id: string
  title: string
  version: string
  markdown: string
  rules: Rule[]
  sources: Source[]
}

const LEVELS: readonly string[] = ['high', 'medium', 'low'] satisfies Level[]

/**
 * Reads a skill file. Throws on a rulebook the app can't score, so that a broken edit fails the tests and the build
 * rather than quietly dropping rules.
 */
export function parseSkill(markdown: string, { rulebook }: { rulebook: boolean }): Skill {
  const id = /^name:\s*(\S+)\s*$/m.exec(markdown)?.[1]
  const version = /^\*\*Version:\*\*\s*(.+?)\s*$/m.exec(markdown)?.[1]
  const title = /^# (.+?)\s*$/m.exec(markdown)?.[1]
  if (id === undefined || version === undefined || title === undefined) throw new Error('A skill file needs a name, a title and a version')

  const rules = [...markdown.matchAll(/^\|\s*([A-Z]{2}-\d{2})\s*\|(.+)\|\s*$/gm)].map(([, ruleId, rest]): Rule => {
    const cells = rest!.split('|').map((cell) => cell.trim())
    const [weight = '', grounding = '', text = '', sources = ''] = cells
    const words = /^\*\*(.+?)\*\*\s*([\s\S]+)$/.exec(text)
    if (cells.length !== 4 || !LEVELS.includes(weight) || words === null) throw new Error(`${id}: rule ${ruleId} can't be read`)
    return {
      id: ruleId!,
      weight: weight as Level,
      grounding,
      title: words[1]!.replace(/\.$/, ''),
      instruction: words[2]!,
      sources: sources.split(',').map((source) => source.trim()).filter(Boolean),
    }
  })
  if (rulebook && rules.length === 0) throw new Error(`${id}: no rules found`)
  if (new Set(rules.map((rule) => rule.id)).size !== rules.length) throw new Error(`${id}: two rules share an ID`)

  const sources = [...markdown.matchAll(/^- \*\*([A-Z]+\d+)\*\*\s*—\s*\[(.+?)\]\((https?:\/\/[^\s)]+)\)/gm)].map(
    ([, sourceId, name, url]): Source => ({ id: sourceId!, title: name!, url: url! }),
  )
  for (const rule of rules) {
    const unknown = rule.sources.find((source) => !sources.some((known) => known.id === source))
    if (unknown !== undefined) throw new Error(`${id}: rule ${rule.id} cites ${unknown}, which isn't in Sources`)
  }
  return { id, title, version, markdown, rules, sources }
}
