import { describe, expect, it } from 'vitest'
import { isDashboardV2Allowed } from '../src/lib/dashboard-v2-access'

const ada = { userId: 'user_2AbC', email: 'Ada@Example.com' }

describe('isDashboardV2Allowed', () => {
  it('denies everyone when the allow-list is unset or empty', () => {
    expect(isDashboardV2Allowed(undefined, ada)).toBe(false)
    expect(isDashboardV2Allowed('', ada)).toBe(false)
    expect(isDashboardV2Allowed(' ,  , ', ada)).toBe(false)
  })

  it('matches a Clerk user ID exactly', () => {
    expect(isDashboardV2Allowed('user_2AbC', ada)).toBe(true)
    expect(isDashboardV2Allowed('user_2abc', ada)).toBe(false)
  })

  it('matches an email without regard to case or spacing', () => {
    expect(isDashboardV2Allowed('other@example.com,\n  ada@example.COM ', ada)).toBe(true)
  })

  it('denies accounts that are not listed, and accounts with no email', () => {
    expect(isDashboardV2Allowed('other@example.com user_other', ada)).toBe(false)
    expect(isDashboardV2Allowed('ada@example.com', { userId: 'user_x', email: '' })).toBe(false)
    expect(isDashboardV2Allowed('ada@example.com', { userId: 'user_x', email: null })).toBe(false)
  })
})
