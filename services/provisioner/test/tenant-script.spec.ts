import { describe, expect, it, vi } from 'vitest'
import type { AppLogger } from '@hotmetal/shared'
import type { CfApiClient, UploadDispatchScriptInput } from '../src/cf-api'
import type { LoadedBundle } from '../src/bundle'
import type { ProvisionerEnv } from '../src/env'
import { uploadTenantScript } from '../src/tenant-script'

function bundle(cache?: { enabled: boolean }): LoadedBundle {
	return {
		manifest: {
			version: 'v1',
			mainModule: 'entry.mjs',
			compatibilityDate: '2026-02-24',
			compatibilityFlags: ['nodejs_compat'],
			modules: [],
			assets: [],
			...(cache ? { cache } : {}),
		},
		modules: [],
		assets: [],
		migrations: null,
	}
}

async function upload(loaded: LoadedBundle): Promise<UploadDispatchScriptInput> {
	const uploadDispatchScript = vi.fn(async () => undefined)
	const cf = { uploadDispatchScript } as unknown as CfApiClient
	const env = {
		DISPATCH_NAMESPACE: 'ns',
		TURNSTILE_SITE_KEY: 'site',
		TURNSTILE_SECRET_KEY: 'secret',
	} as unknown as ProvisionerEnv
	const log = { warn: vi.fn(), info: vi.fn(), error: vi.fn() } as unknown as AppLogger
	await uploadTenantScript(
		cf,
		env,
		{ scriptName: 'pub-1', slug: 'blog', d1DatabaseId: 'd1', r2BucketName: 'r2', kvNamespaceId: 'kv', bundle: loaded },
		log,
	)
	expect(uploadDispatchScript).toHaveBeenCalledTimes(1)
	return (uploadDispatchScript.mock.calls[0] as unknown as [string, UploadDispatchScriptInput])[1]
}

describe('uploadTenantScript cache options', () => {
	it('turns the Workers Cache on only for a bundle that declares it', async () => {
		expect((await upload(bundle({ enabled: true }))).cacheOptions).toEqual({ enabled: true })
	})

	// A bundle built before page caching has no Astro cache provider; enabling the
	// cache for it would cache every GET for up to two hours.
	it('leaves the cache unset for a bundle without a cache block', async () => {
		expect((await upload(bundle())).cacheOptions).toBeUndefined()
	})
})
