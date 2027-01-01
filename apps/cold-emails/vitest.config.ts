import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { scriptedAnthropic } from './test/scripted-anthropic'

// Named here so that a developer's .dev.vars doesn't change what the tests expect.
const SETTINGS = { PUBLIC_URL: 'https://coldemails.hotmetalapp.com', DAILY_SESSIONS_PER_VISITOR: '4', DAILY_SESSIONS_PER_EMAIL: '8', DAILY_SESSIONS_PER_ACCOUNT: '3', DAILY_SESSIONS: '300', DAILY_BUDGET_USD: '60', EXPERT_MODEL: '', COUNCIL_MODEL: '', REVIEWER_MODELS: '' }

// A leads sheet that can't be written to: the result email has to go out all the same.
const BROKEN_SHEET = { LEADS_SPREADSHEET_ID: 'sheet', GOOGLE_SERVICE_ACCOUNT_EMAIL: 'nobody@example.com', GOOGLE_PRIVATE_KEY: 'not a key' }

// Everything runs in the Workers runtime with a real D1 and a real Workflow. Only Anthropic's API and the
// notifications service are stand-ins.
export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: { TEST_MIGRATIONS: await readD1Migrations('./migrations'), ANTHROPIC_API_KEY: 'test', OWNER_KEY: 'the-owner-key', ...BROKEN_SHEET, ...SETTINGS },
        outboundService: scriptedAnthropic,
        workers: [
          {
            name: 'hotmetal-notifications',
            modules: true,
            compatibilityDate: '2026-11-20',
            script: `import { WorkerEntrypoint } from 'cloudflare:workers'
              const sent = []
              export class NotificationsService extends WorkerEntrypoint {
                sendColdEmailCouncilNotification(params) { sent.push(params) }
                sent() { return sent }
              }
              export default { fetch() { return new Response(null) } }`,
          },
        ],
      },
    }),
  ],
  test: { include: ['test/**/*.test.ts'], setupFiles: ['./test/setup.ts'] },
}))
