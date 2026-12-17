// Tests for the live/staging switch (Phase 10 card 6): the live build has no demo.
// Run: cd app && node --test src/lib/creatory/live.test.js
//
// The pure rules are tested directly. Then demo.js, api.js, the shell nav, the Demo data
// switch and the sign-in page are bundled three times with esbuild, each with the
// import.meta.env Vite gives that build (live = default `vite build`, staging =
// `--mode staging`, dev = `vite dev` against the staging app), and checked against each
// other. session.jsx is bundled the same way, with useAuth and the api stubbed.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import * as live from './live.js'

const src = fileURLToPath(new URL('../..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'creatory-live-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const LIVE_ID = '6b1c17f2a584f8128e13c656'
const STAGING_ID = '6b21da7c6f573b9c70fef2b5'
const ENVS = {
  live: { MODE: 'production', DEV: false, PROD: true, SSR: false, BASE_URL: '/', VITE_BASE44_APP_ID: LIVE_ID },
  staging: { MODE: 'staging', DEV: false, PROD: true, SSR: false, BASE_URL: '/', VITE_BASE44_APP_ID: STAGING_ID },
  dev: { MODE: 'development', DEV: true, PROD: false, SSR: false, BASE_URL: '/', VITE_BASE44_APP_ID: STAGING_ID },
}

// ---------- the rule ----------
test('demoAllowedFor: only the staging build and a dev server off the live app get the demo', () => {
  assert.equal(live.demoAllowedFor(ENVS.live), false)
  assert.equal(live.demoAllowedFor(ENVS.staging), true)
  assert.equal(live.demoAllowedFor(ENVS.dev), true)
  // a dev server with no app id at all
  assert.equal(live.demoAllowedFor({ ...ENVS.dev, VITE_BASE44_APP_ID: undefined }), true)
})

test('demoAllowedFor: a dev server pointed at the live app is live', () => {
  // The Base44 hosted preview of the live app runs `vite dev`, and `npm run dev` reads
  // .env.local (the live app): neither gets the demo, which the live backend refuses.
  assert.equal(live.demoAllowedFor({ DEV: true, VITE_BASE44_APP_ID: LIVE_ID }), false)
  assert.equal(live.demoAllowedFor({ ...ENVS.dev, VITE_BASE44_APP_ID: LIVE_ID }), false)
  assert.equal(live.demoAllowedFor({ ...ENVS.dev, MODE: 'staging', VITE_BASE44_APP_ID: LIVE_ID }), false)
})

test('demoAllowedFor: anything unknown or pointed at the live app counts as live', () => {
  assert.equal(live.demoAllowedFor(undefined), false)
  assert.equal(live.demoAllowedFor(null), false)
  assert.equal(live.demoAllowedFor({}), false)
  assert.equal(live.demoAllowedFor('staging'), false)
  assert.equal(live.demoAllowedFor({ MODE: 'test' }), false)
  assert.equal(live.demoAllowedFor({ MODE: 'production', VITE_BASE44_APP_ID: STAGING_ID }), false)
  // a staging-mode build that points at the live app (wrong .env) still has no demo
  assert.equal(live.demoAllowedFor({ ...ENVS.staging, VITE_BASE44_APP_ID: LIVE_ID }), false)
  // DEV must be the boolean Vite sets, not any truthy value
  assert.equal(live.demoAllowedFor({ ...ENVS.live, DEV: 'true' }), false)
  assert.equal(live.LIVE_APP_ID, LIVE_ID)
})

test('the hostname is never consulted', () => {
  const prev = globalThis.window
  globalThis.window = { location: { hostname: 'localhost' }, localStorage: { getItem: () => 'on' } }
  try {
    assert.equal(live.demoAllowedFor(ENVS.live), false)
  } finally {
    globalThis.window = prev
  }
  assert.doesNotMatch(readFileSync(join(src, 'lib/creatory/live.js'), 'utf8'), /window\.|location\.|\.hostname/)
  assert.doesNotMatch(readFileSync(join(src, 'lib/creatory/demo.js'), 'utf8'), /location\.hostname|LOCAL_HOSTS/)
})

test('plain node (no import.meta.env) is live', () => {
  assert.equal(live.DEMO_ALLOWED, false)
  assert.equal(live.IS_LIVE_BUILD, true)
})

test('the client live id matches the server one (shared/v1/demo-world.ts)', () => {
  const server = readFileSync(join(src, '../base44/shared/v1/demo-world.ts'), 'utf8')
  assert.match(server, new RegExp(`LIVE_APP_ID = "${LIVE_ID}"`))
})

const NAV = [
  { group: 'Overview', items: [{ to: '/brand' }, { to: '/brand/messages' }, { to: '/brand/discover' }, { to: '/brand/oasis' }] },
  { group: 'Business', items: [{ to: '/brand/wallet' }, { to: '/brand/analytics' }] },
  { group: 'Old', items: [{ to: '/brand/campaigns/$campaignId' }] },
]

test('navForBuild: live drops the demo-only pages (and empty groups); off live the same array', () => {
  assert.equal(live.navForBuild(NAV, true), NAV)
  const out = live.navForBuild(NAV, false)
  assert.deepEqual(out.map((s) => s.group), ['Overview', 'Business'])
  assert.deepEqual(out.flatMap((s) => s.items.map((i) => i.to)), ['/brand', '/brand/messages', '/brand/wallet'])
  assert.equal(NAV[0].items.length, 4, 'input untouched')
})

test('liveRedirectFor: demo-only pages redirect on live only', () => {
  for (const p of live.DEMO_ONLY_PAGES) {
    assert.equal(live.liveRedirectFor(p.path, true), null)
    assert.equal(live.liveRedirectFor(p.path, false), p.liveRedirect)
    assert.equal(live.isDemoOnlyPage(p.liveRedirect), false, 'never redirects to another demo-only page')
  }
  assert.equal(live.liveRedirectFor('/brand/postings', false), null)
  assert.deepEqual(live.DEMO_ONLY_PAGES.map((p) => p.path).sort(), ['/brand/analytics', '/brand/campaigns/$campaignId', '/brand/discover', '/brand/oasis', '/campaigns/$campaignId'])
})

// Every demo-only page's route file asks liveRedirectFor for its own path in beforeLoad,
// and every redirect target is a real route.
const ROUTE_FILE = {
  '/brand/discover': 'routes/brand/discover.jsx',
  '/brand/analytics': 'routes/brand/analytics.jsx',
  '/brand/oasis': 'routes/brand/oasis.jsx',
  '/brand/campaigns/$campaignId': 'routes/brand/campaigns.$campaignId.jsx',
  '/campaigns/$campaignId': 'routes/_public/campaigns.$campaignId.jsx',
}
const TARGET_FILE = { '/brand': 'routes/brand/index.jsx', '/brand/postings': 'routes/brand/postings.index.jsx', '/marketplace': 'routes/_public/marketplace.jsx' }

test('route files: each demo-only page redirects on live via beforeLoad', () => {
  for (const p of live.DEMO_ONLY_PAGES) {
    const file = join(src, ROUTE_FILE[p.path])
    const code = readFileSync(file, 'utf8')
    assert.match(code, /beforeLoad: \(\) => \{\s*const to = liveRedirectFor\('([^']+)'\)\s*if \(to\) throw redirect\(\{ to, replace: true \}\)/, file)
    assert.equal(code.match(/liveRedirectFor\('([^']+)'\)/)[1], p.path, file)
    assert.ok(existsSync(join(src, TARGET_FILE[p.liveRedirect])), p.liveRedirect)
  }
  // The creator job page's old-campaign fallback is staging/dev only.
  const job = readFileSync(join(src, 'routes/creator/marketplace.$campaignId.jsx'), 'utf8')
  assert.match(job, /notFound=\{DEMO_ALLOWED \? <CampaignDetail embedded \/> : undefined\}/)
  // The brand layout no longer reads the old applications/submissions on every page.
  assert.doesNotMatch(readFileSync(join(src, 'routes/brand.jsx'), 'utf8'), /listApplications|listSubmissions/)
})

// ---------- the real modules, bundled per build ----------
const ENTRY = `
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
export { DEMO_ALLOWED } from '@/lib/creatory/live'
export { demoEnabled, isLocalDev } from '@/lib/creatory/demo'
export { api } from '@/lib/creatory/api'
export { BRAND_NAV, CREATOR_NAV } from '@/components/creatory/shell'
import { DemoSwitch } from '@/components/creatory/shell'
import SignIn from '@/components/creatory/public/SignIn'

const wrap = (el) => renderToString(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>)
export const renderSwitch = () => wrap(<DemoSwitch />)
export function renderSignIn(role) {
  globalThis.__search = role ? { role } : {}
  globalThis.__session = { ready: true, user: null }
  return wrap(<SignIn />)
}
`

const STUBS = {
  session: `
    export { DEMO_ACCOUNTS } from '@/lib/creatory/demo-accounts'
    export const useSession = () => globalThis.__session
    export const homeFor = (u) => '/' + (u?.role ?? '')
  `,
  router: `
    import { createElement } from 'react'
    export const Link = ({ to, children, activeProps, activeOptions, search, params, ...rest }) => createElement('a', { href: to, ...rest }, children)
    export const Outlet = () => null
    export const useNavigate = () => () => {}
    export const useRouterState = () => '/'
    export const useSearch = () => globalThis.__search ?? {}
  `,
  base44Client: `export const base44 = { functions: { invoke: (name, payload) => globalThis.__invoke(name, payload) } }`,
}

const bundles = {}
before(async () => {
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  for (const [name, env] of Object.entries(ENVS)) {
    const out = join(dir, `${name}.mjs`)
    await build({
      stdin: { contents: ENTRY, resolveDir: src, loader: 'jsx' },
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: out,
      jsx: 'automatic',
      loader: { '.js': 'jsx' },
      logLevel: 'silent',
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
      define: { 'import.meta.env': JSON.stringify(env), 'process.env.NODE_ENV': '"production"' },
      plugins: [
        {
          name: 'aliases-and-stubs',
          setup(b) {
            b.onResolve({ filter: /^@\/lib\/creatory\/session$/ }, () => ({ path: 'session', namespace: 'stub' }))
            b.onResolve({ filter: /^@\/api\/base44Client$/ }, () => ({ path: 'base44Client', namespace: 'stub' }))
            b.onResolve({ filter: /^@tanstack\/react-router$/ }, () => ({ path: 'router', namespace: 'stub' }))
            b.onResolve({ filter: /^@\// }, async (args) => b.resolve('./' + args.path.slice(2), { resolveDir: src, kind: args.kind }))
            b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: STUBS[args.path], loader: 'js', resolveDir: src }))
          },
        },
      ],
    })
    bundles[name] = await import(pathToFileURL(out).href)
  }
})

test('bundled: DEMO_ALLOWED and demoEnabled per build', () => {
  assert.equal(bundles.live.DEMO_ALLOWED, false)
  assert.equal(bundles.live.demoEnabled(), false)
  assert.equal(bundles.live.isLocalDev(), false)
  for (const name of ['staging', 'dev']) {
    assert.equal(bundles[name].DEMO_ALLOWED, true, name)
    assert.equal(bundles[name].isLocalDev(), true, name)
    assert.equal(bundles[name].demoEnabled(), true, `${name}: on by default`)
  }
})

test('bundled: the staging/dev switch still turns the demo off', () => {
  const prev = globalThis.window
  globalThis.window = { localStorage: { getItem: () => 'off' } }
  try {
    assert.equal(bundles.staging.demoEnabled(), false)
    assert.equal(bundles.dev.demoEnabled(), false)
    // and the live build stays off whatever the stored switch says
    globalThis.window = { localStorage: { getItem: () => 'on' } }
    assert.equal(bundles.live.demoEnabled(), false)
  } finally {
    globalThis.window = prev
  }
})

test('bundled: live strips demo records from responses; staging and dev keep them', async () => {
  globalThis.__invoke = async (name) => {
    if (name === 'list_public_postings') return { data: { data: { items: [{ id: 'p_demo', is_demo: true }, { id: 'p_real', is_demo: false }], total: 2 } } }
    if (name === 'get_brand_home') return { data: { data: { postings: [{ id: 'x', brand_id: 'brand_trailhead' }, { id: 'y', brand_id: 'b_real' }] } } }
    return { data: { data: { campaigns: [{ id: 'campaign_northwind_morning', brand_id: 'brand_northwind' }, { id: 'c_real', brand_id: 'b_real' }] } } }
  }
  const ids = (list) => list.map((r) => r.id)
  assert.deepEqual(ids((await bundles.live.api.listPublicPostings({})).items), ['p_real'])
  assert.deepEqual(ids((await bundles.live.api.listCampaigns({})).campaigns), ['c_real'])
  assert.deepEqual(ids((await bundles.live.api.getBrandHome({})).postings), ['y'])
  for (const name of ['staging', 'dev']) {
    assert.deepEqual(ids((await bundles[name].api.listPublicPostings({})).items), ['p_demo', 'p_real'], name)
    assert.deepEqual(ids((await bundles[name].api.listCampaigns({})).campaigns), ['campaign_northwind_morning', 'c_real'], name)
  }
})

const navPaths = (nav) => nav.flatMap((s) => s.items.map((i) => i.to))

test('bundled: live brand nav has no Discover, Oasis or Analytics; staging and dev keep them', () => {
  const livePaths = navPaths(bundles.live.BRAND_NAV)
  for (const p of ['/brand/discover', '/brand/oasis', '/brand/analytics']) {
    assert.ok(!livePaths.includes(p), `live: ${p}`)
    assert.ok(navPaths(bundles.staging.BRAND_NAV).includes(p), `staging: ${p}`)
    assert.ok(navPaths(bundles.dev.BRAND_NAV).includes(p), `dev: ${p}`)
  }
  assert.deepEqual(livePaths, ['/brand', '/brand/messages', '/brand/products', '/brand/questions', '/brand/postings', '/brand/wallet', '/brand/settings'])
  assert.deepEqual(navPaths(bundles.live.CREATOR_NAV), navPaths(bundles.staging.CREATOR_NAV), 'creator nav is the same everywhere')
})

test('bundled: the Demo data switch renders on staging and dev, never on live', () => {
  assert.equal(bundles.live.renderSwitch(), '')
  assert.match(bundles.staging.renderSwitch(), /role="switch" aria-checked="true".*Demo data/)
  assert.match(bundles.dev.renderSwitch(), /role="switch" aria-checked="true".*Demo data/)
})

test("bundled: sign-in has no 'Try the demo account' on live", () => {
  for (const role of ['brand', 'creator']) {
    const html = bundles.live.renderSignIn(role)
    assert.match(html, /Continue with Google or email/, `live ${role}: real sign-in still there`)
    assert.doesNotMatch(html, /Try the demo account|Use the demo|demo marketplace/i, `live ${role}`)
    assert.match(bundles.staging.renderSignIn(role), /Try the demo account/, `staging ${role}`)
    assert.match(bundles.dev.renderSignIn(role), /Try the demo account/, `dev ${role}`)
  }
  assert.doesNotMatch(bundles.live.renderSignIn(null), /demo marketplace/i)
  assert.match(bundles.staging.renderSignIn(null), /demo marketplace/i)
})

// ---------- session.jsx, bundled per build ----------
const SESSION_ENTRY = `
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { SessionProvider, useSession, restoreDemoSession, storeDemoSession, DEMO_ACCOUNTS } from '@/lib/creatory/session'
export { restoreDemoSession, storeDemoSession, DEMO_ACCOUNTS }
function Capture() {
  globalThis.__ctx = useSession()
  return null
}
export const renderProvider = () => renderToString(createElement(SessionProvider, null, createElement(Capture)))
`
const SESSION_STUBS = {
  auth: `export const useAuth = () => ({ user: null, isLoadingAuth: false, navigateToLogin: () => {}, logout: () => {} })`,
  api: `export const api = { getMe: async () => { throw new Error('signed out') }, updateMe: async () => ({}) }`,
}

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    get size() {
      return map.size
    },
  }
}
const SESSION_KEY = 'creatory.session.v1'

const sessions = {}
before(async () => {
  for (const [name, env] of Object.entries(ENVS)) {
    const out = join(dir, `session-${name}.mjs`)
    await build({
      stdin: { contents: SESSION_ENTRY, resolveDir: src, loader: 'jsx' },
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: out,
      jsx: 'automatic',
      loader: { '.js': 'jsx' },
      logLevel: 'silent',
      banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
      define: { 'import.meta.env': JSON.stringify(env), 'process.env.NODE_ENV': '"production"' },
      plugins: [
        {
          name: 'session-stubs',
          setup(b) {
            b.onResolve({ filter: /^@\/lib\/AuthContext$/ }, () => ({ path: 'auth', namespace: 'stub' }))
            b.onResolve({ filter: /^\.\/api$/ }, (args) => (args.importer.endsWith('session.jsx') ? { path: 'api', namespace: 'stub' } : undefined))
            b.onResolve({ filter: /^@\// }, async (args) => b.resolve('./' + args.path.slice(2), { resolveDir: src, kind: args.kind }))
            b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: SESSION_STUBS[args.path], loader: 'js', resolveDir: src }))
          },
        },
      ],
    })
    sessions[name] = await import(pathToFileURL(out).href)
  }
})

// Runs fn with a fresh in-memory localStorage as the global one.
async function withStorage(initial, fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const storage = memoryStorage(initial)
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true })
  try {
    return await fn(storage)
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev)
    else delete globalThis.localStorage
  }
}

const OLD_DEMO = JSON.stringify({ id: 'user_demo_brand', role: 'brand', brand_id: 'brand_trailhead', method: 'demo', onboarded: true })

test('session (bundled): a demo session saved by an older build is cleared on live, kept on staging and dev', async () => {
  const storage = memoryStorage({ [SESSION_KEY]: OLD_DEMO })
  assert.equal(sessions.live.restoreDemoSession(storage), null)
  assert.equal(storage.getItem(SESSION_KEY), null, 'live: removed from localStorage')
  // junk under the key goes too
  const junk = memoryStorage({ [SESSION_KEY]: '{not json' })
  assert.equal(sessions.live.restoreDemoSession(junk), null)
  assert.equal(junk.size, 0)
  for (const name of ['staging', 'dev']) {
    const kept = memoryStorage({ [SESSION_KEY]: OLD_DEMO })
    assert.equal(sessions[name].restoreDemoSession(kept)?.method, 'demo', name)
    assert.equal(kept.getItem(SESSION_KEY), OLD_DEMO, `${name}: still stored`)
    // a stored non-demo value is never treated as a session
    const other = memoryStorage({ [SESSION_KEY]: JSON.stringify({ method: 'base44', id: 'x' }) })
    assert.equal(sessions[name].restoreDemoSession(other), null, name)
  }
})

test('session (bundled): nothing can store a demo session on live (signInDemo, switchSide, updateUser)', async () => {
  const storage = memoryStorage()
  assert.equal(sessions.live.storeDemoSession({ ...sessions.live.DEMO_ACCOUNTS.brand }, storage), null)
  assert.equal(sessions.live.storeDemoSession({ ...sessions.live.DEMO_ACCOUNTS.creator, name: 'x' }, storage), null)
  assert.equal(storage.size, 0, 'live: localStorage stays empty')
  const old = memoryStorage({ [SESSION_KEY]: OLD_DEMO })
  sessions.live.storeDemoSession({ ...sessions.live.DEMO_ACCOUNTS.brand }, old)
  assert.equal(old.size, 0, 'live: a write clears an old demo session instead')
  for (const name of ['staging', 'dev']) {
    const st = memoryStorage()
    assert.equal(sessions[name].storeDemoSession({ ...sessions[name].DEMO_ACCOUNTS.brand }, st)?.method, 'demo', name)
    assert.equal(JSON.parse(st.getItem(SESSION_KEY)).brand_id, 'brand_trailhead', name)
  }
})

test('session (bundled): the provider\'s signInDemo leaves localStorage empty on live, signs in on staging and dev', async () => {
  for (const name of ['live', 'staging', 'dev']) {
    await withStorage({}, async (storage) => {
      globalThis.__ctx = null
      sessions[name].renderProvider()
      assert.ok(globalThis.__ctx, `${name}: provider rendered`)
      assert.equal(globalThis.__ctx.user, null, `${name}: nobody signed in`)
      globalThis.__ctx.signInDemo('brand')
      if (name === 'live') assert.equal(storage.size, 0, 'live: signInDemo stored nothing')
      else assert.equal(JSON.parse(storage.getItem(SESSION_KEY)).method, 'demo', name)
      // switchSide with nobody signed in only clears
      await globalThis.__ctx.switchSide('creator')
      assert.equal(storage.getItem(SESSION_KEY), null, `${name}: cleared`)
    })
  }
})

test('session.jsx: the provider restores and saves only through the build-aware helpers', () => {
  const code = readFileSync(join(src, 'lib/creatory/session.jsx'), 'utf8')
  assert.match(code, /setDemoUser\(restoreDemoSession\(localStorage\)\)/)
  assert.match(code, /const saved = storeDemoSession\(next, localStorage\)/)
  assert.equal((code.match(/localStorage\.setItem\(KEY/g) ?? []).length, 0, 'no direct writes of the session key')
  assert.equal((code.match(/storage\.setItem\(KEY/g) ?? []).length, 1, 'one guarded write')
})
