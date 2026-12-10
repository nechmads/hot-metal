import type { WriterAgent } from '../agent/writer-agent'
import { createDraftTools } from './draft-management'
import { createPublishTools } from './cms-publish'
import { createResearchTools } from './research'
import { createWritingTools } from './writing-tools'
import { createImageTools } from './image-tools'

/** `images`: the story's blog lets the partner make images (`writerImagesEnabled`). */
export interface ToolSetOptions {
  images: boolean
}

export function createToolSet(agent: WriterAgent, { images }: ToolSetOptions) {
  return {
    ...createDraftTools(agent),
    ...createPublishTools(agent),
    ...createResearchTools(agent),
    ...createWritingTools(agent),
    ...(images ? createImageTools(agent, 'agent') : {}),
  }
}

/** Tool set for autonomous auto-write mode. Excludes publish_to_cms since publishing is handled by the pipeline. */
export function createAutoWriteToolSet(agent: WriterAgent, { images }: ToolSetOptions, trigger: 'agent' | 'scout' = 'scout') {
  return {
    ...createDraftTools(agent),
    // Auto-write runs under a 9-minute limit, and delegated turns answer another
    // agent's MCP call: neither can wait out a multi-minute research job.
    ...createResearchTools(agent, { quickResearchOnly: true }),
    ...createWritingTools(agent),
    ...(images ? createImageTools(agent, trigger) : {}),
  }
}
