import { describe, expect, it } from 'vitest'
import registry from '../council/registry.json'
import { councilInstructions, councilSkill, expertInstructions, reviewers } from '../worker/ai/registry'
import { parseSkill } from '../worker/ai/skill-file'

describe('the skill files', () => {
  it('load with every rule, weight and source read from the markdown', () => {
    expect(reviewers.map(({ id }) => id)).toEqual(registry.reviewers.map(({ id }) => id))
    for (const { skill } of reviewers) {
      expect(skill.version).toMatch(/^1\.0/)
      expect(skill.rules).toHaveLength(15)
      expect(skill.sources.length).toBeGreaterThan(2)
      // As many as a plain look at the file finds, so a row the parser can't read doesn't go unnoticed.
      expect(skill.markdown.match(/^\| [A-Z]{2}-\d{2} /gm)).toHaveLength(skill.rules.length)
    }
    expect(reviewers[0]!.skill.rules[2]).toMatchObject({ id: 'BR-03', weight: 'high', title: 'Unnoticed possibility' })
    expect(councilSkill.rules).toEqual([])
  })

  it('reach the models whole', () => {
    for (const reviewer of reviewers) expect(expertInstructions(reviewer).startsWith(reviewer.skill.markdown)).toBe(true)
    expect(councilInstructions().startsWith(councilSkill.markdown)).toBe(true)
  })

  it('have presets that name real reviewers', () => {
    const ids = new Set(reviewers.map(({ id }) => id))
    for (const preset of registry.presets) expect(preset.reviewers.every((id) => ids.has(id))).toBe(true)
  })

  const file = (row: string) => `---\nname: x\n---\n# X\n**Version:** 1.0\n${row}\n- **S1** — [A source](https://example.com/a)\n`

  it('are refused when a rule cannot be scored', () => {
    expect(parseSkill(file('| XX-01 | high | Direct | **Title.** Text. | S1 |'), { rulebook: true }).rules).toEqual([
      { id: 'XX-01', weight: 'high', grounding: 'Direct', title: 'Title', instruction: 'Text.', sources: ['S1'] },
    ])
    expect(() => parseSkill(file('| XX-01 | huge | Direct | **Title.** Text. | S1 |'), { rulebook: true })).toThrow("XX-01 can't be read")
    expect(() => parseSkill(file('| XX-01 | high | Direct | **Title.** Text. | S9 |'), { rulebook: true })).toThrow('cites S9')
    expect(() => parseSkill(file(''), { rulebook: true })).toThrow('no rules')
  })
})
