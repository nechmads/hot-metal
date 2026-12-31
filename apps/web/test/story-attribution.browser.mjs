// Run against both production builds with a fixture DAL/CMS and a blocked network.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.FAR88_PLAYWRIGHT_MODULE ?? 'playwright')
const story = 'https://hot-metal-story.hotmetalapp.com'
const app = 'https://hotmetalapp.com'
const custom = 'https://story.example.test'
const preview = 'https://localhost'
const customer = 'https://customer.hotmetalapp.com'
const referrer = 'https://inbound.example.test'
const signupPath = '/sign-up'
const verifyPath = '/sign-up/verify-email-address'
const fixtureUserId = 'user_far88_fixture'
const signupQuery = '?utm_source=blog&utm_medium=quill&utm_campaign=hm-20261216-dogfood-blog'
const article = '/fixture-story'
const publications = fileURLToPath(new URL('../../publications-web/dist/', import.meta.url))
const marketingAssets = fileURLToPath(new URL('../dist/story-clerk/', import.meta.url))
const at = '2026-12-30T10:00:00.000Z'
const post = {
  id: 'fixture-post', slug: article.slice(1), title: 'A fixture Story article', content: '<p>Local fixture only</p>',
  author: 'Fixture author', status: 'published', createdAt: at, updatedAt: at, publishedAt: at,
}
const fixtureDAL = `
import { WorkerEntrypoint } from 'cloudflare:workers';
function publication(slug) {
  return {
    id: 'fixture-' + slug, slug, name: 'Local fixture publication', cmsPublicationId: 'fixture-cms',
    description: 'Local fixture only', tagline: null, logoUrl: null, headerImageUrl: null,
    accentColor: null, socialLinks: null, metaDescription: null, templateId: 'starter',
    feedFullEnabled: false, feedPartialEnabled: false, domainStatus: null, customDomain: null,
    commentsEnabled: false, cmsProvider: 'sonicjs', updatedAt: 0,
  };
}
export class DataLayer extends WorkerEntrypoint {
  getPublicationBySlug(slug) {
    return publication(this.env.WRONG_SLUG ? 'customer' : slug);
  }
  getPublicationByCustomDomain(host) {
    return host === 'story.example.test' ? publication('hot-metal-story') : null;
  }
}
export default { fetch() { return new Response(null, { status: 404 }); } };
`

function renderWorker(name, dal) {
  const modulesRoot = publications + 'server'
  const modules = ['entry.mjs', ...readdirSync(modulesRoot, { recursive: true })
    .filter((file) => file !== 'entry.mjs' && file.endsWith('.mjs'))]
  return {
    name,
    modulesRoot,
    modules: modules.map((file) => ({ type: 'ESModule', path: modulesRoot + '/' + file })),
    compatibilityDate: '2026-02-07',
    compatibilityFlags: ['nodejs_compat'],
    assets: { binding: 'ASSETS', directory: publications + 'client' },
    kvNamespaces: ['SESSION'],
    serviceBindings: { DAL: { name: dal, entrypoint: 'DataLayer' } },
    bindings: { CMS_URL: 'https://cms.example.test', CMS_API_KEY: 'fixture', DEV_PUBLICATION_SLUG: 'hot-metal-story' },
    outboundService(request) {
      const url = new URL(request.url)
      if (url.origin !== 'https://cms.example.test' || url.pathname !== '/api/v1/posts') {
        return new Response('Fixture blocked outbound request', { status: 403 })
      }
      return Response.json({ data: !url.searchParams.has('slug') || url.searchParams.get('slug') === post.slug ? [post] : [] })
    },
  }
}

const runtime = new Miniflare(convertV4MiniflareOptions({
  workers: [
    renderWorker('publication', 'dal'),
    renderWorker('wrong-slug', 'wrong-dal'),
    { name: 'dal', modules: true, script: fixtureDAL },
    { name: 'wrong-dal', modules: true, script: fixtureDAL, bindings: { WRONG_SLUG: true } },
    {
      name: 'marketing',
      modules: true,
      script: 'export default { fetch(request, env) { return env.ASSETS.fetch(request); } };',
      assets: {
        binding: 'ASSETS', directory: marketingAssets,
        assetConfig: { html_handling: 'drop-trailing-slash', not_found_handling: 'single-page-application' },
      },
    },
  ],
}))

function decodePostHogRequest(request) {
  const bytes = request.postDataBuffer()
  if (!bytes?.length) return []
  const text = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes).toString() : bytes.toString()
  const formData = text.startsWith('data=') ? new URLSearchParams(text).get('data') : null
  const payload = JSON.parse(formData ? Buffer.from(formData, 'base64').toString() : text)
  if (payload.api_key !== 'phc_far88_mock') return []
  return payload.batch ?? (payload.event ? [payload] : [])
}

let browser
try {
  const workers = {
    publication: await runtime.getWorker('publication'),
    wrong: await runtime.getWorker('wrong-slug'),
    marketing: await runtime.getWorker('marketing'),
  }
  browser = await chromium.launch({
    executablePath: process.env.FAR88_CHROMIUM,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  })

  async function isolatedBrowser({ wrongSlug = false, gpc = false, posthogOptOut = false, oldApex = false } = {}) {
    const context = await browser.newContext({
      serviceWorkers: 'block',
      // Exercise normal SDK capture in a fully intercepted browser fixture.
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
    })
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { value: false }))
    if (gpc) await context.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }))
    if (posthogOptOut) await context.addInitScript(() => {
      if (location.origin === 'https://hotmetalapp.com') localStorage.setItem('__ph_opt_in_out_phc_far88_mock', '0')
    })
    const events = []
    const productEvents = []
    const requests = []
    const analyticsAttempts = []
    await context.route('**/*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      requests.push(request.url())
      if (url.origin === referrer) {
        return route.fulfill({ contentType: 'text/html', body: `<a href="${story}/?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=first-touch&amp;utm_content=top_link&amp;utm_term=founders&amp;email=example%40test.invalid">Read Story</a>` })
      }
      if (oldApex && url.origin === app && url.pathname === '/story-analytics') {
        assert.equal(request.method(), 'HEAD', 'do not embed the SPA fallback')
        return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': story } })
      }
      if (url.hostname.endsWith('.posthog.com')) {
        analyticsAttempts.push(request.url())
        if (process.env.FAR88_DEBUG) console.error('PostHog fixture', request.method(), url.pathname, url.searchParams.get('compression'))
        const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
        if (request.method() === 'POST' && /^\/(?:i\/v0\/e|e|batch)\/?$/.test(url.pathname)) {
          for (const event of decodePostHogRequest(request)) {
            if (event.properties?.analytics_scope === 'story_journey') events.push(event)
            else productEvents.push(event)
          }
        }
        return route.fulfill({ status: request.method() === 'OPTIONS' ? 204 : 200, headers, contentType: 'application/json', body: request.method() === 'OPTIONS' ? undefined : '{}' })
      }
      const worker = url.origin === app ? workers.marketing
        : url.origin === story && wrongSlug ? workers.wrong
        : [story, custom, preview, customer].includes(url.origin) ? workers.publication : undefined
      if (!worker) return route.abort()
      const response = await worker.fetch(url.href, { redirect: 'manual', method: request.method(), headers: { 'Sec-Fetch-Mode': request.resourceType() === 'document' ? 'navigate' : 'cors' } })
      const headers = Object.fromEntries(response.headers)
      delete headers['content-encoding']
      delete headers['content-length']
      const body = Buffer.from(await response.arrayBuffer())
      if (process.env.FAR88_DEBUG && url.origin === app && url.pathname.startsWith('/story-analytics')) {
        console.error(request.method(), url.href, response.status, headers, body.toString().slice(0, 500))
      }
      return route.fulfill({ status: response.status, headers, body })
    })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    page.on('console', (message) => {
      if (process.env.FAR88_DEBUG && message.type() === 'error') console.error(message.text())
    })
    page.on('pageerror', (error) => console.error('Browser error:', error.message))
    return { context, page, events, productEvents, requests, analyticsAttempts }
  }

  async function waitForEvents(events, count) {
    const deadline = Date.now() + 5000
    while (events.length < count && Date.now() < deadline) await new Promise((done) => setTimeout(done, 25))
    assert.equal(events.length, count, JSON.stringify(events))
  }

  async function verifyProductPageviews(productEvents, path) {
    const forPath = (name) => productEvents.filter(({ event, properties }) => event === name && properties.path === path)
    const deadline = Date.now() + 8000
    while ((!forPath('Page Viewed').length || !forPath('$pageview').length) && Date.now() < deadline) {
      await new Promise((done) => setTimeout(done, 25))
    }
    assert.equal(forPath('Page Viewed').length, 1, JSON.stringify(productEvents.map(({ event, properties }) => [event, properties.path])))
    assert.equal(forPath('$pageview').length, 1, path)
    const [{ properties }] = forPath('$pageview')
    assert.ok(properties.distinct_id)
    assert.equal(forPath('Page Viewed')[0].properties.distinct_id, properties.distinct_id)
    assert.equal(properties.analytics_scope, undefined)
    return properties.distinct_id
  }

  async function verifySignupFlow(session, { authenticate = false, redirect } = {}) {
    const { page, productEvents, events } = session
    const signup = page.getByTestId('fixture-clerk-signup')
    await signup.waitFor()
    assert.equal(await signup.getAttribute('data-path'), signupPath)
    assert.equal(await signup.getAttribute('data-routing'), 'path')
    assert.equal(await signup.getAttribute('data-sign-in'), '/sign-in')
    assert.equal(await signup.getAttribute('data-redirect'), redirect ?? null)

    const anonymousId = await verifyProductPageviews(productEvents, signupPath)
    await page.getByRole('button', { name: 'Fixture open verification' }).click()
    await page.waitForURL(app + verifyPath)
    assert.equal(await verifyProductPageviews(productEvents, verifyPath), anonymousId)
    if (authenticate) {
      await page.getByRole('button', { name: 'Fixture verify email' }).click()
      await page.getByRole('button', { name: 'Fixture continue signed in' }).click()
      await page.waitForURL(app + '/about')
      assert.equal(await verifyProductPageviews(productEvents, '/about'), fixtureUserId)
      const identify = productEvents.filter(({ event }) => event === '$identify')
      assert.equal(identify.length, 1)
      assert.equal(identify[0].properties.distinct_id, fixtureUserId)
      assert.equal(identify[0].properties.$anon_distinct_id, anonymousId)
    } else {
      assert.equal(productEvents.some(({ event }) => event === '$identify'), false)
    }
    assert.ok(events.every(({ distinct_id }) => distinct_id !== anonymousId && distinct_id !== fixtureUserId))
  }

  const happy = await isolatedBrowser()
  await happy.page.goto(referrer + '/private?email=referrer@example.test')
  await happy.page.getByRole('link', { name: 'Read Story' }).click()
  const allow = happy.page.getByRole('button', { name: 'Allow analytics', exact: true })
  try {
    await allow.waitFor({ timeout: 5000 })
  } catch (error) {
    console.error('Story consent failed to become visible', happy.page.url(), happy.requests,
      await happy.page.locator('hotmetal-story-analytics').evaluateAll((elements) => elements.map((element) => element.outerHTML)),
      await Promise.all(happy.page.frames().map(async (frame) => [frame.url(), await frame.title()])))
    throw error
  }
  assert.equal(happy.analyticsAttempts.length, 0)
  assert.deepEqual(await happy.context.cookies([story, app]), [])
  await allow.click()
  await waitForEvents(happy.events, 1)
  await happy.page.evaluate((url) => {
    // Exercise normal Astro client navigation with a second campaign on the next page.
    const link = [...document.links].find((element) => new URL(element.href).pathname === url)
    link.setAttribute('href', url + '?utm_source=other&utm_medium=social&utm_campaign=second-touch')
  }, article)
  await happy.page.getByRole('link', { name: post.title }).first().click()
  await waitForEvents(happy.events, 2)
  const cta = happy.page.getByRole('link', { name: 'Start writing free' })
  assert.equal(await cta.getAttribute('href'), app + '/sign-up' + signupQuery)
  await cta.click()
  await happy.page.waitForURL(app + '/sign-up' + signupQuery)
  await waitForEvents(happy.events, 4)
  assert.deepEqual(happy.events.map(({ event }) => event), ['$pageview', '$pageview', 'story_signup_cta_clicked', 'story_signup_arrived'])
  assert.equal(new Set(happy.events.map(({ distinct_id }) => distinct_id)).size, 1)
  assert.deepEqual(happy.events.map(({ properties }) => properties.$host), [new URL(story).host, new URL(story).host, new URL(story).host, new URL(app).host])
  assert.deepEqual(happy.events.map(({ properties }) => properties.$pathname), ['/', article, article, '/sign-up'])
  assert.equal(happy.events[0].properties.$referrer, referrer + '/')
  assert.equal(happy.events[0].properties.$referring_domain, new URL(referrer).host)
  assert.equal(happy.events[0].properties.utm_source, 'newsletter')
  assert.equal(happy.events[0].properties.utm_medium, 'email')
  assert.equal(happy.events[0].properties.utm_campaign, 'first-touch')
  assert.equal(happy.events[0].properties.utm_content, 'top_link')
  assert.equal(happy.events[0].properties.utm_term, 'founders')
  assert.equal(happy.events[1].properties.utm_campaign, 'second-touch')
  assert.equal(happy.events[2].properties.article_path, article)
  assert.equal(happy.events[3].properties.utm_campaign, 'first-touch')
  for (const { properties } of happy.events) {
    assert.equal(properties.story_first_utm_campaign, 'first-touch')
    assert.equal(properties.$process_person_profile, false)
    assert.doesNotMatch(JSON.stringify(properties), /example%?40|@example|email=|[?]/)
  }
  await happy.page.reload()
  await happy.page.waitForLoadState('networkidle')
  assert.equal(happy.events.length, 4)

  for (const path of ['/sign-up/', '/sign-up/verify-email-address', '/SIGN-UP', '/sign-in']) {
    await happy.page.goto(app + path + signupQuery, { referer: story + '/' })
    await happy.page.waitForLoadState('networkidle')
    assert.equal(happy.events.length, 4, path)
  }
  await happy.page.goto(app + '/privacy')
  await happy.page.getByRole('button', { name: 'Turn off Story analytics' }).click()
  await happy.page.goto(story + article)
  await happy.page.getByRole('button', { name: 'Allow analytics', exact: true }).waitFor()
  await happy.page.getByRole('link', { name: 'Start writing free' }).click()
  await happy.page.waitForURL(app + '/sign-up' + signupQuery)
  await happy.page.waitForLoadState('networkidle')
  assert.equal(happy.events.length, 4, 'apex opt-out applies after stored consent')
  await happy.context.close()
  console.log('PASS normal index → article → existing CTA → exact sign-up, first touch, distinct_id, referrer, reload and apex revocation')

  const denied = await isolatedBrowser()
  await denied.page.goto(story + article + '?utm_campaign=declined')
  await denied.page.getByRole('button', { name: 'Decline analytics' }).click()
  await denied.page.reload()
  await denied.page.getByText('Story analytics is off.').waitFor()
  await denied.page.getByRole('link', { name: 'Start writing free' }).click()
  await denied.page.waitForURL(app + '/sign-up' + signupQuery)
  await denied.page.waitForLoadState('networkidle')
  await verifySignupFlow(denied)
  assert.deepEqual(denied.events, [])
  assert.equal(await denied.page.evaluate(() => localStorage.getItem('hotmetal:story-analytics:visit')), null)
  await denied.context.close()

  const direct = await isolatedBrowser()
  await direct.page.goto(app + signupPath + signupQuery + '&redirect_url=%2Fabout')
  await verifySignupFlow(direct, { authenticate: true, redirect: '/about' })
  assert.deepEqual(direct.events, [])
  await direct.context.close()

  for (const withReferrer of [true, false]) {
    const session = await isolatedBrowser()
    await session.page.goto(story + article + '?utm_campaign=consented')
    await session.page.getByRole('button', { name: 'Allow analytics', exact: true }).click()
    await waitForEvents(session.events, 1)
    const link = session.page.getByRole('link', { name: 'Start writing free' })
    if (!withReferrer) await link.evaluate((element) => element.referrerPolicy = 'no-referrer')
    await link.click()
    await session.page.waitForURL(app + signupPath + signupQuery)
    await waitForEvents(session.events, withReferrer ? 3 : 2)
    await verifySignupFlow(session, { authenticate: withReferrer })
    assert.deepEqual(session.events.map(({ event }) => event), withReferrer
      ? ['$pageview', 'story_signup_cta_clicked', 'story_signup_arrived']
      : ['$pageview', 'story_signup_cta_clicked'])
    await session.context.close()
  }
  console.log('PASS product sign-up and verification pageviews, fixture auth/identify, and separate Story attribution with or without a referrer')

  for (const option of [{ gpc: true }, { posthogOptOut: true }, { oldApex: true }]) {
    const protectedBrowser = await isolatedBrowser(option)
    await protectedBrowser.page.goto(story + article)
    await protectedBrowser.page.waitForLoadState('networkidle')
    assert.equal(await protectedBrowser.page.getByRole('button', { name: 'Allow analytics', exact: true }).isVisible(), false)
    assert.deepEqual(protectedBrowser.analyticsAttempts, [])
    if (option.posthogOptOut) {
      await protectedBrowser.page.getByRole('link', { name: 'Start writing free' }).click()
      await protectedBrowser.page.getByRole('button', { name: 'Fixture open verification' }).waitFor()
      await assert.rejects(protectedBrowser.page.waitForRequest((request) => {
        const url = new URL(request.url())
        return url.hostname === 'us.i.posthog.com' && /^\/(?:i\/v0\/e|e|batch)\/?$/.test(url.pathname)
      }, { timeout: 4000 }), { name: 'TimeoutError' })
      assert.deepEqual(protectedBrowser.events, [])
      assert.deepEqual(protectedBrowser.productEvents, [])
    }
    await protectedBrowser.context.close()
  }
  console.log('PASS explicit rejection, Global Privacy Control, PostHog opt-out, and legacy apex fallback')

  for (const [base, wrongSlug] of [[custom, false], [preview, false], [customer, false], [story, true]]) {
    const negative = await isolatedBrowser({ wrongSlug })
    for (const path of ['/', article]) {
      const response = await negative.page.goto(base + path)
      assert.equal(response.status(), 200, base + path)
      await negative.page.waitForLoadState('networkidle')
      assert.equal(await negative.page.locator('hotmetal-story-analytics, [data-story-signup]').count(), 0, base + path)
    }
    assert.equal(negative.requests.some((url) => /story-analytics|posthog\.com/.test(url)), false)
    assert.deepEqual(await negative.context.cookies([base]), [])
    assert.equal(await negative.page.evaluate(() => Object.keys(localStorage).length), 0)
    await negative.context.close()
  }
  console.log('PASS no analytics markup, code, cookie, storage, or events for custom, preview, another customer, or Story host with wrong slug')

  const nonArticle = await isolatedBrowser()
  for (const path of ['/posts', '/rss', '/unknown-fixture-article']) {
    await nonArticle.page.goto(story + path)
    assert.equal(await nonArticle.page.locator('hotmetal-story-analytics').count(), 0, path)
  }
  assert.equal(nonArticle.requests.some((url) => /story-analytics|posthog\.com/.test(url)), false)
  await nonArticle.context.close()
  console.log('PASS no analytics on the Story archive, feed or missing-article page')
} finally {
  await browser?.close()
  await runtime.dispose()
}
