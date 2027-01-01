import type {
  ColdEmailCouncil,
  ColdEmailRequest,
  ColdEmailReview,
  ColdEmailStarted,
} from '@hotmetal/shared'
import type { AuthenticatedCaller } from './caller'
import { authorizeAction, type AuthorizationDependencies } from './authorization'
import { BusinessError, type BusinessErrorCode } from './errors'

export interface ColdEmailDependencies
  extends Pick<AuthorizationDependencies, 'users' | 'connections' | 'mcpEnabled'> {
  /** The Cold Email Council, a Worker of its own (docs/cold-email-council.md). */
  council: ColdEmailCouncil
  /** Told why the Council couldn't be reached. The caller only learns that it couldn't. */
  onUnavailable(error: unknown): void
}

export type ReviewColdEmailCommand = Omit<ColdEmailRequest, 'accountId'>

const CODES: Record<(ColdEmailStarted & { ok: false })['reason'], BusinessErrorCode> = {
  invalid: 'VALIDATION_ERROR',
  too_long: 'PAYLOAD_TOO_LARGE',
  daily_limit: 'RATE_LIMITED',
  busy: 'SERVICE_UNAVAILABLE',
}

async function reach<T>(
  work: () => Promise<T>,
  dependencies: ColdEmailDependencies,
): Promise<T> {
  try {
    return await work()
  } catch (error) {
    dependencies.onUnavailable(error)
    throw new BusinessError(
      'The Cold Email Council is unavailable. Please try again in a minute.',
      'SERVICE_UNAVAILABLE',
    )
  }
}

/** Starts a review, which takes up to a minute and costs money, so it needs write permission. It sends nothing to anyone. */
export async function reviewColdEmail(
  caller: AuthenticatedCaller,
  input: ReviewColdEmailCommand,
  dependencies: ColdEmailDependencies,
): Promise<{ reviewId: string; status: 'working'; url: string }> {
  const { user } = await authorizeAction(caller, 'write', dependencies)
  const started = await reach(
    // Last, so that a request body can't name another account.
    () => dependencies.council.startReview({ ...input, accountId: user.id }),
    dependencies,
  )
  if (!started.ok) throw new BusinessError(started.message, CODES[started.reason])
  return { reviewId: started.reviewId, status: 'working', url: started.url }
}

export async function getColdEmailReview(
  caller: AuthenticatedCaller,
  reviewId: string,
  dependencies: ColdEmailDependencies,
): Promise<ColdEmailReview> {
  const { user } = await authorizeAction(caller, 'read', dependencies)
  const review = await reach(
    () => dependencies.council.readReview(user.id, reviewId),
    dependencies,
  )
  if (review === null)
    throw new BusinessError('Cold email review not found', 'NOT_FOUND')
  return review
}
