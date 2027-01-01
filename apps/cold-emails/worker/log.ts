import { createLogger, flushLogs } from '@hotmetal/shared'

/** Our own, not the shared `logger()`: that one keeps the first name it is given, and importing the package gives it one. */
export const log = createLogger({ service: 'cold-emails' })

/** Ours, and what the shared package logged while working for us. */
export const flush = async (): Promise<void> => {
  await Promise.all([log.flush(), flushLogs()])
}
