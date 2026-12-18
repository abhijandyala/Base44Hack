// Renders the /admin page to HTML (react-dom/server) with the session, router and Base44
// client stubbed, and the query cache seeded with the shapes from docs/build/admin-design.md.
// Run: cd app && node --test src/components/creatory/admin/AdminPage.test.js
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const src = fileURLToPath(new URL('../../..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'creatory-admin-page-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const ENTRY = `
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import AdminPage from '@/components/creatory/admin/AdminPage'
import { PersonCard } from '@/components/creatory/admin/People'
export { BRAND_NAV, navFor } from '@/components/creatory/shell'

export function renderPerson(person) {
  const qc = new QueryClient()
  return renderToString(<QueryClientProvider client={qc}><ul><PersonCard person={person} /></ul></QueryClientProvider>)
}

export function render(tab, { session = { ready: true, user: { is_admin: true, role: 'brand' } }, seed = [], errors = [] } = {}) {
  globalThis.__session = session
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, retryOnMount: false } } })
  for (const [key, data] of seed) qc.setQueryData(key, data)
  for (const [key, message] of errors) {
    qc.getQueryCache().build(qc, { queryKey: key }).setState({ status: 'error', error: new Error(message), fetchStatus: 'idle' })
  }
  return renderToString(<QueryClientProvider client={qc}><AdminPage tab={tab} onTab={() => {}} /></QueryClientProvider>)
}
`

const STUBS = {
  session: `export const useSession = () => globalThis.__session; export const homeFor = (u) => '/' + (u?.role ?? '')`,
  router: `
    import { createElement } from 'react'
    export const Link = ({ to, children, activeProps, activeOptions, search, ...rest }) => createElement('a', { href: to, ...rest }, children)
    export const Outlet = () => null
    export const useNavigate = () => () => {}
    export const useRouterState = () => '/'
  `,
  base44Client: `export const base44 = { functions: { invoke: async () => { throw new Error('no network in tests') } } }`,
}

let render, renderPerson, navFor, BRAND_NAV
before(async () => {
  const out = join(dir, 'page.mjs')
  await build({
    stdin: { contents: ENTRY, resolveDir: src, loader: 'jsx' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    jsx: 'automatic',
    loader: { '.js': 'jsx' },
    logLevel: 'silent',
    // react-dom/server (CommonJS) requires node builtins.
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    define: { 'import.meta.env': '{"MODE":"test"}', 'process.env.NODE_ENV': '"production"' },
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
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  ;({ render, renderPerson, navFor, BRAND_NAV } = await import(pathToFileURL(out).href))
})

const page = (items, counts = COUNTS, next_cursor = null) => ({ pages: [{ items, counts, next_cursor }], pageParams: [null] })
const COUNTS = { checks_needing_review: 2, ownership: 1, reports: 5, disputes: 3, payout_holds: 4 }

// The shapes below are what app/base44/shared/v1/admin.ts returns: checkItems, reportOut +
// targetSummary, overview and findPeople.
const PREVIEW = { kind: 'mp4', url: 'https://example.test/v.mp4', poster: 'https://example.test/poster.jpg' }
const CHECK = {
  submission_id: 'sub1',
  status: 'ready',
  attempt: 1,
  sent_at: '2026-12-15T10:00:00Z',
  posting: { id: 'post1', title: 'Does the mug keep coffee hot?', status: 'live' },
  brand: { id: 'b1', name: 'Acme' },
  creator: { id: 'c1', name: 'Sam', user_id: 'u1' },
  flagged: [
    { criterion: 'not_ai_generated', label: 'Not AI-generated', reason_code: 'likely_ai_generated', plain: 'The AI thinks this video may be AI-made.', answer: 'yes', confidence: 0.9, evidence: {} },
    { criterion: 'safe_content', label: 'Safe to show', reason_code: null, plain: 'The safety check flagged something in this video.', answer: null, confidence: 0.6, evidence: { quote: 'a knife' } },
  ],
  preview: PREVIEW,
  preview_url: PREVIEW.url,
}

const target = (over = {}) => ({
  kind: 'submission',
  id: 's1',
  found: true,
  who: { kind: 'creator', id: 'c1', name: 'Sam', user_id: 'u1' },
  what: 'Video for "Blue kettle"',
  link: null,
  status: 'approved',
  submission_id: 's1',
  money_state: 'clearing',
  can_refund: true,
  preview_url: null,
  ...over,
})
const report = (over = {}) => ({
  report_id: 'r1',
  target_kind: 'submission',
  target_id: 's1',
  reason_code: 'not_owner',
  note: 'That is my kettle',
  status: 'open',
  resolution: null,
  resolved_by: null,
  resolved_at: null,
  reporter_user_id: 'u9',
  created_at: '2026-12-15T10:00:00Z',
  target: target(),
  ...over,
})

test('non-founders see Not found and no tabs', () => {
  const html = render('checks', { session: { ready: true, user: { is_admin: false, role: 'creator' } } })
  assert.match(html, /Not found/)
  assert.doesNotMatch(html, /role="tablist"/)
  const signedOut = render('checks', { session: { ready: true, user: null } })
  assert.match(signedOut, /Not found/)
})

test('waiting for the session shows neither the page nor Not found', () => {
  const html = render('checks', { session: { ready: false, user: null } })
  assert.doesNotMatch(html, /Not found|role="tablist"/)
})

test('founders get six tabs with counts from admin_list_queue', () => {
  const html = render('checks', { seed: [[['admin-queue', 'checks_needing_review'], page([CHECK])]] })
  for (const label of ['Checks', 'Ownership', 'Reports', 'Disputes', 'Money', 'People']) assert.match(html, new RegExp(`role="tab"[^>]*>${label}`))
  assert.match(html, /aria-selected="true"[^>]*>Checks<span[^>]*>2<\/span>/)
  assert.match(html, />Disputes<span[^>]*>3<\/span>/)
  assert.match(html, />Money<span[^>]*>4<\/span>/)
  assert.doesNotMatch(html, />People<span/)
  // Full width: no centered max-width column around the page.
  assert.match(html, /<main class="flex-1 space-y-6 px-5 pb-16 sm:px-8 lg:px-12">/)
  assert.doesNotMatch(html, /text-xs|text-\[11px\]|text-\[13px\]/)
})

test('Checks: loading, empty, error and a flagged video', () => {
  assert.match(render('checks'), /animate-pulse/)
  assert.match(render('checks', { seed: [[['admin-queue', 'checks_needing_review'], page([])]] }), /No videos to check/)
  assert.match(render('checks', { errors: [[['admin-queue', 'checks_needing_review'], 'Founders only']] }), /role="alert".*Founders only/)
  const html = render('checks', { seed: [[['admin-queue', 'checks_needing_review'], page([CHECK], COUNTS, 'c2')]] })
  assert.match(html, /Does the mug keep coffee hot\?/)
  assert.match(html, /Sam · Acme · Ready/)
  assert.match(html, /Looks AI-generated \(90%\)/)
  assert.match(html, /May not be safe to show \(60%\): a knife/)
  // the queue's preview is played as is, poster included
  assert.match(html, /poster="https:\/\/example\.test\/poster\.jpg"/)
  // the note matches the backend's 500-character limit
  assert.match(html, /aria-label="Note"[^>]*maxLength="500"|maxLength="500"[^>]*aria-label="Note"/)
  assert.match(html, />Pass</)
  assert.match(html, /disabled=""[^>]*>Fail</)
  assert.match(html, /Show more/)
})

test('Ownership: the moved Proofs screen', () => {
  const proofs = { items: [{ ownership_id: 'o1', item_label: 'Blue kettle', creator: { first_name: 'Ana' }, code: 'K7Q2', status: 'needs_admin', submitted_at: null }] }
  const html = render('ownership', { seed: [[['admin-proofs'], proofs]] })
  assert.match(html, /Blue kettle/)
  assert.match(html, /K7Q2/)
  assert.match(html, />Verify</)
  assert.match(render('ownership', { seed: [[['admin-proofs'], { items: [] }]] }), /Nothing to check/)
})

test('Reports and Disputes: three resolutions; refund only where the backend allows it', () => {
  const paid = report()
  const disputes = render('disputes', { seed: [[['admin-queue', 'disputes'], page([paid])]] })
  assert.match(disputes, /Doesn&#x27;t own the item|Doesn't own the item/)
  assert.match(disputes, /Sam · Video for &quot;Blue kettle&quot;/)
  assert.doesNotMatch(disputes, /object Object/)
  for (const label of ['Dismiss', 'Remove content', 'Suspend user', 'Refund to brand wallet']) assert.match(disputes, new RegExp(`disabled=""[^>]*>(<svg[^]*?</svg>)?${label}<`))
  const reports = render('reports', { seed: [[['admin-queue', 'reports'], page([{ ...paid, report_id: 'r2' }])]] })
  assert.doesNotMatch(reports, /Refund to brand wallet/)
  // an answer dispute: the answer's own status, the button still shows
  const answer = report({ report_id: 'r3', target_kind: 'answer', target_id: 'a1', target: target({ kind: 'answer', id: 'a1', status: 'published', link: '/answers/a1', what: 'Answer for "Blue kettle"' }) })
  const answerHtml = render('disputes', { seed: [[['admin-queue', 'disputes'], page([answer])]] })
  assert.match(answerHtml, /Refund to brand wallet/)
  assert.match(answerHtml, /href="\/answers\/a1"/)
  // already refunded, or paid by hand: no button
  for (const t of [target({ money_state: 'reversed', can_refund: false }), target({ can_refund: false })]) {
    assert.doesNotMatch(render('disputes', { seed: [[['admin-queue', 'disputes'], page([report({ target: t })])]] }), /Refund to brand wallet/)
  }
  // a message report: who is a brand
  const message = report({ report_id: 'r4', target_kind: 'message', target_id: 'm1', reason_code: 'harassment', target: { kind: 'message', id: 'm1', found: true, who: { kind: 'brand', id: 'b1', name: 'Acme', user_id: 'u2' }, what: 'Rude words', link: null, status: 'visible', conversation_id: 'cv1' } })
  const messageHtml = render('reports', { seed: [[['admin-queue', 'reports'], page([message])]] })
  assert.match(messageHtml, /Acme · Rude words/)
  assert.doesNotMatch(messageHtml, /object Object/)
  assert.match(render('reports', { seed: [[['admin-queue', 'reports'], page([])]] }), /No open reports/)
  assert.match(render('disputes', { seed: [[['admin-queue', 'disputes'], page([])]] }), /No open disputes/)
})

test('Money: switches, check, holds, give back only where allowed, refunds', () => {
  // moneyAction overview: Railway's adminMoney plus creator, brand and posting names.
  const overview = {
    payments_mode: 'simulated',
    switches: {
      payouts: { paused: true, reason: 'Ledger mismatch', set_by: 'u0', set_at: '2026-12-15T09:00:00Z' },
      topups: { paused: false, reason: null, set_by: null, set_at: '1970-01-01T00:00:00.000Z' },
    },
    holds: [{ creator_id: 'c1', reason: 'Dispute', set_by: 'u0', set_at: '2026-12-15T10:00:00Z', creator_name: 'Sam' }],
    failed_payouts: [{ id: 'p1', creator_id: 'c2', amount_cents: 5000, failure: 'account_closed', at: '2026-12-14T10:00:00Z', creator_name: 'Ana' }],
    stuck_payouts: [{ id: 'p2', creator_id: 'c3', amount_cents: 700, status: 'in_transit', at: '2026-12-13T10:00:00Z', creator_name: 'Lee' }],
    reservations: [
      { posting_id: 'post1', brand_id: 'b1', cents: 4000, brand_name: 'Acme', posting: { id: 'post1', title: 'Old draft', status: 'draft' }, can_give_back: true },
      { posting_id: 'post2', brand_id: 'b1', cents: 2000, brand_name: 'Acme', posting: { id: 'post2', title: 'Picking winners', status: 'picking' }, can_give_back: false },
    ],
    refunds: [
      { id: 'rf1', brand_id: 'b1', amount_cents: 1500, status: 'settled', created_at: '2026-12-13T10:00:00Z', test: true, failure: null, brand_name: 'Acme' },
      { id: 'rf2', brand_id: 'b2', amount_cents: 900, status: 'failed', created_at: '2026-12-12T10:00:00Z', test: false, failure: 'charge_disputed', brand_name: null },
    ],
    last_check: { id: '7', kind: 'manual', ran_at: '2026-12-16T03:00:00Z', ok: false, status: 'mismatch', findings: [{ check: 'stripe_short', severity: 'critical', message: 'Off by $1' }] },
    alerts: [],
  }
  const html = render('money', { seed: [[['admin-money'], overview]] })
  assert.match(html, /Payouts paused/)
  assert.match(html, /Ledger mismatch/)
  assert.match(html, />Turn on</)
  assert.match(html, /Pause top-ups/)
  assert.match(html, /Run money check now/)
  assert.match(html, /1 thing doesn&#x27;t match/)
  assert.match(html, /bg-red-50 text-red-900">Off by \$1</)
  assert.match(html, /Sam/)
  assert.match(html, />Release</)
  assert.match(html, /account_closed/)
  assert.match(html, /\$50\.00/)
  assert.match(html, /In transit over a day/)
  assert.match(html, />Lee</)
  assert.equal((html.match(/>Give back</g) ?? []).length, 1)
  assert.match(html, />Old draft</)
  assert.match(html, />Acme · draft</)
  assert.match(html, />Picking winners</)
  assert.doesNotMatch(html, />post1<|>post2</)
  // the refund reason matches the backend's 300-character limit
  assert.match(html, /maxLength="300"[^>]*aria-label="Reason"|aria-label="Reason"[^>]*maxLength="300"/)
  assert.match(html, /Refund to card/)
  assert.match(html, /\$15\.00/)
  assert.match(html, /Test money/)
  assert.match(html, /charge_disputed/)
  assert.match(html, /id="admin-refunds"/)
  // a refund brand the overview names is offered by name; an unnamed one by its id
  assert.match(html, /<option value="b1">Acme<\/option>/)
  assert.match(html, /<option value="b2">b2<\/option>/)
  assert.match(render('money'), /animate-pulse/)
  assert.match(render('money', { errors: [[['admin-money'], 'Railway is not linked']] }), /Railway is not linked/)
})

test('People: search first, then each person with their actions', () => {
  assert.match(render('people'), /Find someone by email or id/)
  const person = {
    user: { id: 'u1', email: 'sam@example.test', full_name: 'Sam Lee', suspended: false },
    creator_profiles: [{ id: 'c1', first_name: 'Sam', status: 'active', payout_status: 'on_hold' }],
    memberships: [
      { id: 'm1', brand_id: 'b1', brand_name: 'Acme', role: 'owner', status: 'active' },
      { id: 'm2', brand_id: 'b2', brand_name: 'Globex', role: 'member', status: 'suspended' },
    ],
    brands: [{ id: 'b1', name: 'Acme', status: 'active', money_approved: false, money_approved_at: null, money_approved_by: null, suspended_reason: null }],
  }
  const html = renderPerson(person)
  assert.match(html, /Sam Lee/)
  assert.match(html, /sam@example\.test/)
  assert.match(html, />Suspend</)
  assert.match(html, /Payouts held/)
  assert.match(html, />Release payouts</)
  assert.match(html, />Approve for money</)
  // brand seats from findPeople's memberships
  assert.match(html, />Globex</)
  assert.match(html, />member</)
  assert.match(html, />owner</)
  assert.equal((html.match(/>suspended</g) ?? []).length, 1)
  const suspended = renderPerson({ ...person, user: { ...person.user, suspended: true }, creator_profiles: [{ id: 'c1', status: 'suspended' }], brands: [{ id: 'b1', name: 'Acme', status: 'suspended', money_approved: true }] })
  assert.match(suspended, />Suspended</)
  assert.match(suspended, />Unsuspend</)
  assert.match(suspended, />Hold payouts</)
  assert.match(suspended, />Remove approval</)
})

test('nav: the Admin link only for founders', () => {
  assert.equal(navFor(BRAND_NAV, { is_admin: false }), BRAND_NAV)
  assert.equal(navFor(BRAND_NAV, null), BRAND_NAV)
  const items = navFor(BRAND_NAV, { is_admin: true }).flatMap((s) => s.items)
  assert.deepEqual(items.filter((i) => i.to === '/admin').map((i) => i.label), ['Admin'])
})
