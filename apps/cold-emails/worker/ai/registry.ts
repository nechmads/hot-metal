/** The reviewers, from council/registry.json and the skill files it names. To add one, add its file and its entry there. */
import councilPrompt from '../../council/prompts/council.md?raw'
import expertPrompt from '../../council/prompts/expert.md?raw'
import registry from '../../council/registry.json'
import type { ReviewerInfo } from '../../shared/contract'
import { parseSkill, type Skill } from './skill-file'

const files = import.meta.glob<string>('../../council/skills/*.md', { query: '?raw', import: 'default', eager: true })

function load(name: string, options: { rulebook: boolean }): Skill {
  const markdown = files[`../../council/skills/${name}.md`]
  if (markdown === undefined) throw new Error(`council/skills/${name}.md is missing`)
  const skill = parseSkill(markdown, options)
  if (skill.id !== name) throw new Error(`council/skills/${name}.md calls itself ${skill.id}`)
  return skill
}

export interface Reviewer extends ReviewerInfo {
  skill: Skill
}

export const reviewers: readonly Reviewer[] = registry.reviewers.map(({ skill, ...info }) => ({ ...info, skill: load(skill, { rulebook: true }) }))
export const councilSkill: Skill = load(registry.council.skill, { rulebook: false })

const byId = new Map(reviewers.map((reviewer) => [reviewer.id, reviewer]))
export const findReviewer = (id: string): Reviewer | undefined => byId.get(id)

/** The same for every visitor, so the provider can cache it. */
export const expertInstructions = (reviewer: Reviewer): string => `${reviewer.skill.markdown}\n\n---\n\n${expertPrompt}`
export const councilInstructions = (): string => `${councilSkill.markdown}\n\n---\n\n${councilPrompt}`
