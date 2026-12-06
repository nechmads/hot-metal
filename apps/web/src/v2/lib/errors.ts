/**
 * The server's own error message when it is meant for people (the API's
 * `{error}` text), otherwise the fallback. Transport failures ("HTTP 502",
 * "Unauthorized", a network TypeError) get the fallback.
 */
export function errorText(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || (err.name !== 'Error' && err.name !== 'QuotaExceededError')) return fallback
  const message = err.message.trim()
  if (!message || /^HTTP \d+$/.test(message) || message === 'Unauthorized' || message === 'Request failed') return fallback
  return message
}
