import { describe, expect, it } from 'vitest'
import { clerkAssetOrigin, clerkAssetPath } from '../src/lib/clerk-asset-failure'

describe('Clerk asset recovery boundary', () => {
  const origin = 'https://clerk.example.invalid'
  const ui = '/npm/@clerk/ui@1.47.2/dist/framework_ui_10e788_1.47.2.js'

  it('derives the configured front-end origin from Clerk’s publishable key', () => {
    expect(clerkAssetOrigin(`pk_live_${btoa('clerk.example.invalid$')}`)).toBe(origin)
    expect(clerkAssetOrigin(`pk_test_${btoa('test.clerk.accounts.dev$')}`)).toBe('https://test.clerk.accounts.dev')
    expect(clerkAssetOrigin(`pk_test_${btoa('user@clerk.example.invalid$')}`)).toBeNull()
    expect(clerkAssetOrigin('pk_test_bad')).toBeNull()
    expect(clerkAssetOrigin(undefined)).toBeNull()
  })

  it('keeps only the two Clerk script families on the configured origin', () => {
    expect(clerkAssetPath(`${origin}${ui}?v=1`, origin)).toBe(ui)
    expect(clerkAssetPath(`${origin}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, origin)).not.toBeNull()
    expect(clerkAssetPath(`https://other.example.invalid${ui}`, origin)).toBeNull()
    expect(clerkAssetPath(`http://clerk.example.invalid${ui}`, origin)).toBeNull()
    expect(clerkAssetPath(`${origin}/v1/client`, origin)).toBeNull()
    expect(clerkAssetPath(`${origin}/other?path=${ui}`, origin)).toBeNull()
    expect(clerkAssetPath(ui, origin)).toBeNull()
  })
})
