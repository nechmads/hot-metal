import type { Tool, ToolSet } from 'ai'
import { stepDetail, type TalkActivity, type TalkSource, type TalkStep } from '../../lib/talk-activity'
import { collectSources, findsSources } from './backend'

/** The most recent finds kept for the chips. */
const MAX_SOURCES = 12

type ActivitySnapshot = Omit<TalkActivity, 'type' | 'liveSessionId'>
type Execute = (input: unknown, options: { toolCallId: string }) => unknown

function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return !!value && typeof value === 'object' && Symbol.asyncIterator in value
}

/** Our research tools catch their own errors and answer `{ success: false }` instead of throwing. */
function reportsFailure(output: unknown): boolean {
  return !!output && typeof output === 'object' && (output as { success?: unknown }).success === false
}

/**
 * Tracks what the partner's lookups are doing during one Talk call, so the
 * writer sees it while they wait ("Searching the web · remote work stats",
 * then the sources found). Every change goes to `publish` as a full snapshot,
 * so a missed message never leaves the browser out of step.
 */
export class TalkActivityTracker {
  private busy = false
  private steps: TalkStep[] = []
  private readonly sources = new Map<string, TalkSource>()

  constructor(private readonly publish: (snapshot: ActivitySnapshot) => void) {}

  /** A lookup starts: its steps replace the last lookup's. */
  begin(): void {
    this.busy = true
    this.steps = []
    this.emit()
  }

  end(): void {
    this.busy = false
    // A step still running when the lookup ends (aborted, or the model stopped) didn't finish.
    this.steps = this.steps.map((step) => (step.state === 'running' ? { ...step, state: 'failed' } : step))
    this.emit()
  }

  /** The same tools, reporting each call as it starts and ends. */
  observe(tools: ToolSet): ToolSet {
    const observed: ToolSet = {}
    for (const [name, original] of Object.entries(tools)) {
      const execute = original.execute as Execute | undefined
      if (!execute) {
        observed[name] = original
        continue
      }
      // Copy every property, not only enumerable ones, so nothing the SDK reads is lost.
      const wrapped = Object.defineProperties({}, Object.getOwnPropertyDescriptors(original)) as Tool
      wrapped.execute = ((input: unknown, options: { toolCallId: string }) => {
        const id = options.toolCallId
        this.start({ id, tool: name, detail: stepDetail(name, input), state: 'running' })
        let result: unknown
        try {
          result = execute(input, options)
        } catch (error) {
          this.finish(id, 'failed', [])
          throw error
        }
        // A streaming tool must hand its iterable straight back to the SDK; we can't see inside it.
        if (isAsyncIterable(result)) {
          this.finish(id, 'done', [])
          return result
        }
        return Promise.resolve(result).then(
          (output) => {
            if (reportsFailure(output)) this.finish(id, 'failed', [])
            else this.finish(id, 'done', findsSources(name) ? collectSources([output]) : [])
            return output
          },
          (error: unknown) => {
            this.finish(id, 'failed', [])
            throw error
          },
        )
      }) as Tool['execute']
      observed[name] = wrapped
    }
    return observed
  }

  private start(step: TalkStep): void {
    this.steps = [...this.steps, step]
    this.emit()
  }

  private finish(id: string, state: 'done' | 'failed', found: TalkSource[]): void {
    this.steps = this.steps.map((step) => (step.id === id ? { ...step, state } : step))
    // Keep the most recent finds: the writer cares about what the partner is talking about now.
    // Within one result, add the best-ranked last, so it is among the chips the panel shows.
    for (const source of [...found].reverse()) {
      this.sources.delete(source.url)
      this.sources.set(source.url, source)
      if (this.sources.size > MAX_SOURCES) this.sources.delete(this.sources.keys().next().value as string)
    }
    this.emit()
  }

  private emit(): void {
    try {
      this.publish({ busy: this.busy, steps: this.steps, sources: [...this.sources.values()] })
    } catch {
      // Showing progress must never break the lookup itself.
    }
  }
}
