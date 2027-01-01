import { logger } from '@hotmetal/shared'
import type { ColdEmailDependencies } from '../bl/cold-emails'

export function createColdEmailDependencies(
  env: Pick<Env, 'DAL' | 'COLD_EMAILS' | 'MCP_ENABLED'>,
): ColdEmailDependencies {
  return {
    users: { getById: (id) => env.DAL.getUserById(id) },
    connections: { getById: (id) => env.DAL.getMcpConnectionById(id) },
    mcpEnabled: env.MCP_ENABLED === 'true',
    council: {
      startReview: (request) => env.COLD_EMAILS.startReview(request),
      readReview: (accountId, reviewId) =>
        env.COLD_EMAILS.readReview(accountId, reviewId),
    },
    onUnavailable: (error) =>
      logger('web').error('Cold Email Council is unavailable', {
        component: 'cold-emails',
        error: error instanceof Error ? error.message : String(error),
      }),
  }
}
