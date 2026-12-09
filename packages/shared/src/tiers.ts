export type TierName = 'creator' | 'growth' | 'enterprise'

export interface TierLimits {
  topicsPerPublication: number
  postsPerWeekPerPublication: number
  publicationsPerUser: number
  customWritingStylesLimit: number
  timesPerDayScheduleAllowed: boolean
  /**
   * Images a writer can have made in a UTC day: every option the image dialog
   * shows and every image the writing partner makes counts as one (about
   * $0.04 to $0.07 each on fal).
   */
  imagesPerDay: number
  /** The longest a Talk (live voice) call can run before it ends on its own. GPT-Live bills about $0.05 a minute. */
  talkMinutesPerCall: number
  /** Talk calls a writer can start in a UTC day. */
  talkCallsPerDay: number
}

/** Tier definitions. -1 = unlimited. */
const TIER_CONFIG: Record<TierName, TierLimits> = {
  creator: {
    topicsPerPublication: 3,
    postsPerWeekPerPublication: 3,
    publicationsPerUser: 2,
    customWritingStylesLimit: 0,
    timesPerDayScheduleAllowed: false,
    imagesPerDay: 40,
    talkMinutesPerCall: 10,
    talkCallsPerDay: 3,
  },
  growth: {
    topicsPerPublication: -1,
    postsPerWeekPerPublication: 10,
    publicationsPerUser: 5,
    customWritingStylesLimit: 5,
    timesPerDayScheduleAllowed: true,
    imagesPerDay: 120,
    talkMinutesPerCall: 30,
    talkCallsPerDay: 10,
  },
  enterprise: {
    topicsPerPublication: -1,
    postsPerWeekPerPublication: -1,
    publicationsPerUser: -1,
    customWritingStylesLimit: -1,
    timesPerDayScheduleAllowed: true,
    imagesPerDay: 400,
    talkMinutesPerCall: 60,
    talkCallsPerDay: 30,
  },
}

export const TIER_DISPLAY_NAMES: Record<TierName, string> = {
  creator: 'Creator',
  growth: 'Growth',
  enterprise: 'Enterprise',
}

export const UPGRADE_EMAIL = 'hello@hotmetalapp.com'

export function getTierLimits(tier: string): TierLimits {
  if (tier in TIER_CONFIG) return TIER_CONFIG[tier as TierName]
  return TIER_CONFIG.creator
}

export function getTierDisplayName(tier: string): string {
  if (tier in TIER_DISPLAY_NAMES) return TIER_DISPLAY_NAMES[tier as TierName]
  return 'Creator'
}

export function isUnlimited(limit: number): boolean {
  return limit === -1
}
