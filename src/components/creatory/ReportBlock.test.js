// Renders the report and block controls and the screens that place them (react-dom/server),
// with the session, router and Base44 client stubbed and the query cache seeded with the
// shapes from docs/build/report-block-design.md. The answer page and job page fixtures are
// built by the backend's own shapers (base44/shared/v1/answer-page.ts, public-postings.ts),
// so they carry exactly the fields the real responses carry. The dropdown is stubbed to
// render its items inline, so tests can tell Report from Block in a closed menu.
// Run: cd app && node --test src/components/creatory/ReportBlock.test.js
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { legalTextsPlugin } from '../../legal/esbuild-plugin.js'

const src = fileURLToPath(new URL('../..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'creatory-report-block-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const ENTRY = `
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BlockDialog, BlockedList, ReportDialog, SafetyMenu, blocksKey } from '@/components/creatory/ReportBlock'
import { Thread } from '@/components/creatory/messages/Thread'
import CreatorProfile from '@/components/creatory/public/CreatorProfile'
import AnswerView from '@/components/creatory/public/AnswerView'
import { JobPage } from '@/components/creatory/public/Jobs'
export { blocksKey }
export { answerPage, ownsAnswer } from '../base44/shared/v1/answer-page.ts'
export { publicPostingOut } from '../base44/shared/v1/public-postings.ts'

export function render(node, { session = SIGNED_OUT, seed = [] } = {}) {
  globalThis.__session = session
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, retryOnMount: false } } })
  for (const [key, data] of seed) qc.setQueryData(key, data)
  return renderToString(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}
const SIGNED_OUT = { user: null, isSignedIn: false, ready: true, signInWithBase44: () => {} }

export const ui = {
  menu: (props) => <SafetyMenu {...props} />,
  report: (props) => <ReportDialog open onClose={() => {}} {...props} />,
  block: (props) => <BlockDialog open onClose={() => {}} {...props} />,
  blocked: (props) => <BlockedList {...props} />,
  thread: (props) => <Thread basePath="/brand/messages" onBack={() => {}} {...props} />,
  profile: () => <CreatorProfile />,
  answer: (props) => <AnswerView {...props} />,
  job: (props) => <JobPage postingId="p1" {...props} />,
}
`

const STUBS = {
  session: `export const useSession = () => globalThis.__session; export const homeFor = () => '/'`,
  router: `
    import { createElement } from 'react'
    export const Link = ({ to, children, activeProps, activeOptions, search, params, ...rest }) => createElement('a', { href: to, ...rest }, children)
    export const Outlet = () => null
    export const useNavigate = () => () => {}
    export const useRouterState = () => '/'
    export const useParams = () => globalThis.__params ?? {}
    export const useSearch = () => ({})
  `,
  dropdown: `
    import { createElement as h } from 'react'
    export const DropdownMenu = ({ children }) => h('div', null, children)
    export const DropdownMenuTrigger = ({ children }) => children
    export const DropdownMenuContent = ({ children }) => h('div', { role: 'menu' }, children)
    export const DropdownMenuItem = ({ children }) => h('div', { role: 'menuitem' }, children)
  `,
  base44Client: `export const base44 = { functions: { invoke: async () => { throw new Error('no network in tests') } } }`,
}

let render, ui, blocksKey, answerPage, ownsAnswer, publicPostingOut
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
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    define: { 'import.meta.env': '{"MODE":"test"}', 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'aliases-and-stubs',
        setup(b) {
          b.onResolve({ filter: /^@\/lib\/creatory\/session$/ }, () => ({ path: 'session', namespace: 'stub' }))
          b.onResolve({ filter: /^@\/components\/ui\/dropdown-menu$/ }, () => ({ path: 'dropdown', namespace: 'stub' }))
          b.onResolve({ filter: /^@\/api\/base44Client$/ }, () => ({ path: 'base44Client', namespace: 'stub' }))
          b.onResolve({ filter: /^@tanstack\/react-router$/ }, () => ({ path: 'router', namespace: 'stub' }))
          b.onResolve({ filter: /^@\// }, async (args) => b.resolve('./' + args.path.slice(2), { resolveDir: src, kind: args.kind }))
          b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: STUBS[args.path], loader: 'js', resolveDir: src }))
        },
      },
      // The job page's apply button reaches the legal drafts (Phase 10 card 5).
      legalTextsPlugin,
    ],
  })
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  ;({ render, ui, blocksKey, answerPage, ownsAnswer, publicPostingOut } = await import(pathToFileURL(out).href))
})

const signIn = (user) => ({ user, isSignedIn: true, ready: true, signInWithBase44: () => {} })
const BRAND = { id: 'u1', role: 'brand', brand_id: 'b1', brands: [{ brand_id: 'b1' }], creator_id: null, method: 'base44' }
const CREATOR = { id: 'u2', role: 'creator', brand_id: null, brands: [], creator_id: 'c1', method: 'base44' }
const count = (html, s) => html.split(s).length - 1

test('SafetyMenu: one ⋯ trigger; nothing when there is nothing to offer', () => {
  const html = render(ui.menu({ label: 'Job options', report: { kind: 'posting', id: 'p1' } }))
  assert.equal(count(html, 'aria-label="Job options"'), 1)
  assert.equal(render(ui.menu({ label: 'Empty', report: null, block: null })), '')
  // Block needs list_blocks (or a known state) and a signed-in caller: signed out, only Report.
  const out = render(ui.menu({ label: 'X', block: { as: 'brand', target: { brand_id: 'b1', creator_id: 'c1' }, name: 'Sam' } }))
  assert.equal(out, '')
  const known = render(ui.menu({ label: 'Y', block: { as: 'brand', target: { brand_id: 'b1', creator_id: 'c1' }, name: 'Sam', blocked: false } }), { session: signIn(BRAND) })
  assert.equal(count(known, 'aria-label="Y"'), 1)
  const listed = render(ui.menu({ label: 'Z', block: { as: 'brand', target: { brand_id: 'b1', creator_id: 'c1' }, name: 'Sam' } }), {
    session: signIn(BRAND),
    seed: [[blocksKey('brand', 'b1'), { blocks: [] }]],
  })
  assert.equal(count(listed, 'aria-label="Z"'), 1)
})

test('ReportDialog lists the reasons for the kind and a note box', () => {
  const html = render(ui.report({ kind: 'message', id: 'm1' }))
  assert.match(html, /Report this message/)
  for (const label of ['Spam', 'Harassment', 'Inappropriate', 'Something else']) assert.ok(html.includes(label), label)
  assert.ok(!html.includes('Fake or AI-made'))
  assert.match(html, /maxLength="1000"/)
  assert.match(html, /Send report/)
  const answer = render(ui.report({ kind: 'answer', id: 'a1' }))
  assert.ok(answer.includes('They don&#x27;t own the item'))
})

test('BlockDialog says what a block does; unblock says what happens next', () => {
  const html = render(ui.block({ as: 'brand', target: { brand_id: 'b1', creator_id: 'c1' }, name: 'Sam', blocked: false }), { session: signIn(BRAND) })
  assert.match(html, /Block Sam\?/)
  assert.ok(html.includes('They can&#x27;t message you or send videos to your jobs. Your conversation closes.'))
  const un = render(ui.block({ as: 'creator', target: { brand_id: 'b1', creator_id: 'c1' }, name: 'Acme', blocked: true }), { session: signIn(CREATOR) })
  assert.match(un, /Unblock Acme\?/)
  assert.match(un, /unless they blocked you too/)
})

test('BlockedList shows own blocks with Unblock, or a plain empty line', () => {
  const blocks = [
    { brand_id: 'b1', brand_name: 'Acme', creator_id: 'c1', creator_name: 'Sam', by: 'brand', mine: true, created_at: '2026-12-01T00:00:00Z' },
    { brand_id: 'b1', brand_name: 'Acme', creator_id: 'c2', creator_name: 'Ana', by: 'creator', mine: false, created_at: '2026-12-02T00:00:00Z' },
  ]
  const html = render(ui.blocked({ as: 'brand', brandId: 'b1' }), { session: signIn(BRAND), seed: [[blocksKey('brand', 'b1'), { blocks }]] })
  assert.match(html, /Blocked/)
  assert.match(html, /Sam/)
  assert.ok(!html.includes('Ana'), 'rows the other side made are not listed')
  assert.equal(count(html, '>Unblock<'), 1)
  const empty = render(ui.blocked({ as: 'creator' }), { session: signIn(CREATOR), seed: [[blocksKey('creator'), { blocks: [] }]] })
  assert.match(empty, /You haven&#x27;t blocked any brands\./)
  assert.match(empty, /rounded-card/)
})

const convo = (over = {}) => ({
  conversation: { id: 'cv1', brand_id: 'b1', creator_id: 'c1', other: { id: 'c1', name: 'Sam', photo_url: null }, posting: null, status: 'open', can_send: true, read_only: false, blocked_by_me: false, blocked_by_them: false, ...over },
  messages: [
    { id: 'm1', sender: 'creator', mine: false, body: 'Hi there', removed: false, created_at: '2026-12-10T10:00:00Z' },
    { id: 'm2', sender: 'creator', mine: false, body: 'Removed by Creatory', removed: true, created_at: '2026-12-10T10:01:00Z' },
    { id: 'm3', sender: 'brand', mine: true, body: 'Hello', removed: false, created_at: '2026-12-10T10:02:00Z' },
  ],
})

test('Thread: Report on the other side messages only, Block in the header', () => {
  const html = render(ui.thread({ role: 'brand', conversationId: 'cv1' }), { session: signIn(BRAND), seed: [[['conversation', 'cv1'], convo()]] })
  assert.equal(count(html, 'aria-label="Message options"'), 1, 'not on removed or own messages')
  assert.equal(count(html, 'aria-label="Conversation options"'), 1)
  assert.match(html, /Write a message/)
})

test('Thread: blocked by me says so; demo threads get no menus', () => {
  const mine = render(ui.thread({ role: 'brand', conversationId: 'cv1' }), { session: signIn(BRAND), seed: [[['conversation', 'cv1'], convo({ status: 'blocked', can_send: false, blocked_by_me: true })]] })
  assert.match(mine, /You blocked Sam\./)
  assert.ok(!mine.includes('Write a message'))
  const theirs = render(ui.thread({ role: 'brand', conversationId: 'cv1' }), { session: signIn(BRAND), seed: [[['conversation', 'cv1'], convo({ status: 'blocked', can_send: false, blocked_by_them: true })]] })
  assert.match(theirs, /This conversation is blocked\./)
  const demo = render(ui.thread({ role: 'brand', conversationId: 'cv1' }), { session: signIn(BRAND), seed: [[['conversation', 'cv1'], convo({ read_only: true, can_send: false })]] })
  assert.ok(!demo.includes('Message options'))
  assert.ok(!demo.includes('Conversation options'))
})

// Pair mode: a brand opening a creator it has no thread with (get_conversation by pair).
const PAIR = { brand_id: 'b1', creator_id: 'c1', other: { id: 'c1', name: 'Sam', photo_url: null } }
const pairData = (over = {}) => ({ conversation: null, messages: [], next_cursor: null, can_start: false, blocked_by_me: false, blocked_by_them: false, ...over })
const pairThread = (data) => render(ui.thread({ role: 'brand', pair: PAIR }), { session: signIn(BRAND), seed: [[['conversation', PAIR], data]] })

test('Thread pair mode: a blocked pair says so and offers Unblock, not "send you a video"', () => {
  const mine = pairThread(pairData({ blocked_by_me: true }))
  assert.match(mine, /You blocked Sam\./)
  assert.ok(!mine.includes('once they send you a video'))
  assert.ok(!mine.includes('Write a message'))
  assert.ok(!mine.includes('Say hello.'))
  assert.equal(count(mine, 'aria-label="Conversation options"'), 1)
  assert.ok(mine.includes('>Unblock Sam<'))
  const theirs = pairThread(pairData({ blocked_by_them: true }))
  assert.match(theirs, /This conversation is blocked\./)
  assert.ok(!theirs.includes('once they send you a video'))
  assert.ok(!theirs.includes('Unblock Sam'))
})

test('Thread pair mode: can start offers the composer and Block; otherwise the plain empty state', () => {
  const start = pairThread(pairData({ can_start: true }))
  assert.match(start, /Write a message/)
  assert.ok(start.includes('>Block Sam<'))
  const none = pairThread(pairData())
  assert.match(none, /You can message a creator once they send you a video\./)
})

const PROFILE = (viewer) => ({
  viewer,
  profile: { id: 'c1', first_name: 'Sam', photo_url: null, region: null, age_range: null, attributes: [], intro: { status: 'none', playback: null, duration_s: null } },
  stats: { approved_answers: 0, on_time_rate: null, rating: null, owned_items: 0, verified_items: 0, joined_at: '2026-01-01T00:00:00Z' },
  owned_items: [],
  approved_answers: [],
})

test('Creator profile: Report for others, nothing for the creator themselves', () => {
  globalThis.__params = { creatorId: 'c1' }
  const pub = render(ui.profile(), { seed: [[['creator-profile', 'c1', null], PROFILE('public')]] })
  assert.equal(count(pub, 'aria-label="Profile options"'), 1)
  const self = render(ui.profile(), { session: signIn(CREATOR), seed: [[['creator-profile', 'c1', null], PROFILE('self')]] })
  assert.equal(count(self, 'aria-label="Profile options"'), 0)
  assert.match(self, /Edit your profile/)
})

test('Creator profile as a brand member: Report and Block in the options menu', () => {
  globalThis.__params = { creatorId: 'c1' }
  const html = render(ui.profile(), {
    session: signIn(BRAND),
    seed: [[['creator-profile', 'c1', null], PROFILE('brand')], [blocksKey('brand', 'b1'), { blocks: [] }]],
  })
  assert.equal(count(html, 'aria-label="Profile options"'), 1)
  assert.ok(html.includes('>Report<'))
  assert.ok(html.includes('>Block Sam<'))
  const blocked = render(ui.profile(), {
    session: signIn(BRAND),
    seed: [
      [['creator-profile', 'c1', null], PROFILE('brand')],
      [blocksKey('brand', 'b1'), { blocks: [{ brand_id: 'b1', brand_name: 'Acme', creator_id: 'c1', creator_name: 'Sam', by: 'brand', mine: true, created_at: '2026-12-01T00:00:00Z' }] }],
    ],
  })
  assert.ok(blocked.includes('>Unblock Sam<'))
  // A creator looking at another creator: Report only.
  const peer = render(ui.profile(), { session: signIn({ ...CREATOR, creator_id: 'c9' }), seed: [[['creator-profile', 'c1', null], PROFILE('public')]] })
  assert.ok(peer.includes('>Report<'))
  assert.ok(!peer.includes('Block Sam'))
})

// A tiny in-memory stand-in for the service-role entities: filter by equal fields (and $in).
const fakeDb = (tables) =>
  Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [
      name,
      {
        filter: async (q = {}) =>
          rows.filter((r) => Object.entries(q).every(([k, v]) => (v && typeof v === 'object' && '$in' in v ? v.$in.includes(r[k]) : r[k] === v))),
      },
    ]),
  )

// Rows as stored: answer a1 by creator c1 (user u2) for brand b1 (member u1).
const STORED = {
  CreatorProfile: [{ id: 'c1', user_id: 'u2' }],
  BrandMember: [{ id: 'bm1', brand_id: 'b1', user_id: 'u1', status: 'active' }],
  Brand: [{ id: 'b1', name: 'Acme', status: 'active', colors: { primary: '#1269C1' } }],
  Answer: [{ id: 'a1', brand_id: 'b1', creator_id: 'c1', product_id: null, status: 'published', placements: ['answer_page'], published_at: '2026-12-01T00:00:00Z', public: { provider: 'dev', file_url: 'https://x/v.mp4' }, creator_card: { first_name: 'Sam' }, question_id: null, submission_id: null, posting_id: null }],
  BrandProduct: [],
  BrandQuestion: [],
  Submission: [],
  Posting: [],
  Ownership: [],
}
// What get_answer_page answers for a1 to the caller (user id or null), built the way its
// entry.ts builds it: the backend's answerPage() plus answer.mine from ownsAnswer().
const answerFixture = async (userId = null) => {
  const db = fakeDb(STORED)
  const page = await answerPage(db, STORED.Answer[0])
  const mine = userId ? await ownsAnswer(db, userId, STORED.Answer[0]) : false
  return { ...page, answer: { ...page.answer, mine } }
}
const answerSeed = async (session) => [[['answer-page', 'a1'], await answerFixture(session?.user?.id ?? null)]]
const answerHtml = async (session) => render(ui.answer({ answerId: 'a1' }), { session, seed: await answerSeed(session) })

test('Answer page fixture comes from the backend shaper', async () => {
  const page = await answerFixture()
  assert.equal(page.answer.id, 'a1')
  assert.equal(page.brand.name, 'Acme')
  assert.equal(page.brand.id, 'b1')
  assert.equal(page.answer.mine, false)
  assert.equal((await answerFixture('u2')).answer.mine, true, 'its creator')
  assert.equal((await answerFixture('u1')).answer.mine, true, 'its brand team')
  assert.equal((await answerFixture('u9')).answer.mine, false)
  assert.ok(!('creator_id' in page.answer), 'never says who the creator is')
})

test('Answer page: Report for signed-out shoppers and other users', async () => {
  const out = await answerHtml()
  assert.equal(count(out, 'aria-label="Answer options"'), 1)
  assert.ok(out.includes('>Report<'))
  const other = await answerHtml(signIn({ ...CREATOR, id: 'u9', creator_id: 'c9' }))
  assert.equal(count(other, 'aria-label="Answer options"'), 1)
  const otherBrand = await answerHtml(signIn({ ...BRAND, id: 'u8', brand_id: 'b8', brands: [{ brand_id: 'b8' }] }))
  assert.equal(count(otherBrand, 'aria-label="Answer options"'), 1)
})

// get_answer_page's answer.mine hides Report from the answer's creator and its brand's team
// (report_content would answer own_content).
test('Answer page: no Report for its own creator', async () => {
  const html = await answerHtml(signIn(CREATOR))
  assert.equal(count(html, 'aria-label="Answer options"'), 0)
  assert.match(html, /Sam/)
})
test('Answer page: no Report for its own brand', async () => {
  const html = await answerHtml(signIn(BRAND))
  assert.equal(count(html, 'aria-label="Answer options"'), 0)
  // A member whose session doesn't list the brand still gets none: answer.mine decides.
  const stale = await answerHtml(signIn({ ...BRAND, brand_id: null, brands: [] }))
  assert.equal(count(stale, 'aria-label="Answer options"'), 0)
})

// What get_public_posting answers for p1 (entry.ts shape), with the backend's publicPostingOut().
const POSTING = { id: 'p1', brand_id: 'b1', product_id: 'pr1', status: 'open', question_text: 'Does it fit?', price_cents: 2500, submission_cap: 5, spots_taken: 0, answers_wanted: 1, deadline_at: '2027-01-31T00:00:00Z', published_at: '2026-12-01T00:00:00Z', brief: { requirements: ['Show the fit'], shot_list: [], avoid: [] }, match: [] }
const PRODUCT = { id: 'pr1', title: 'Rain jacket', image_url: null, url: null }
const jobFixture = (viewer) => {
  const out = publicPostingOut(POSTING, { brand: STORED.Brand[0], product: PRODUCT })
  return { posting: out, brand: out.brand, product: { title: PRODUCT.title, image_url: null, url: null }, spots_left: out.spots_left, viewer }
}
const CREATOR_VIEWER = { signed_in: true, owns_item: false, ownership_id: null, proof: null, match: 'unknown', match_rules: [], my_submission: null }
const jobSeed = (signedIn, creator, viewer) => [[['public-posting', 'p1', signedIn, creator], jobFixture(viewer)]]

test('Job page: Report for signed-out visitors and creators', () => {
  const out = render(ui.job(), { seed: jobSeed(false, false, { signed_in: false }) })
  assert.equal(count(out, 'aria-label="Job options"'), 1)
  assert.ok(out.includes('>Report<'))
  const creator = render(ui.job({ creator: true }), { session: signIn(CREATOR), seed: jobSeed(true, true, CREATOR_VIEWER) })
  assert.equal(count(creator, 'aria-label="Job options"'), 1)
  assert.ok(creator.includes('>Report<'))
})

// get_public_posting's brand.id lets a creator Block the brand; viewer.own (a signed-in member
// of the posting's brand) hides the menu on the brand's own job.
test('Job page: a creator can Block the brand', () => {
  assert.equal(jobFixture(CREATOR_VIEWER).posting.brand.id, 'b1')
  const html = render(ui.job({ creator: true }), { session: signIn(CREATOR), seed: [...jobSeed(true, true, { ...CREATOR_VIEWER, own: false }), [blocksKey('creator'), { blocks: [] }]] })
  assert.ok(html.includes('>Report<'))
  assert.ok(html.includes('>Block Acme<'))
  const blocked = render(ui.job({ creator: true }), {
    session: signIn(CREATOR),
    seed: [
      ...jobSeed(true, true, { ...CREATOR_VIEWER, own: false }),
      [blocksKey('creator'), { blocks: [{ brand_id: 'b1', brand_name: 'Acme', creator_id: 'c1', creator_name: 'Sam', by: 'creator', mine: true, created_at: '2026-12-01T00:00:00Z' }] }],
    ],
  })
  assert.ok(blocked.includes('>Unblock Acme<'))
  // A brand member of another brand: Report, never Block.
  const other = render(ui.job(), { session: signIn({ ...BRAND, id: 'u8', brand_id: 'b8', brands: [{ brand_id: 'b8' }] }), seed: jobSeed(true, false, { signed_in: true, own: false }) })
  assert.ok(other.includes('>Report<'))
  assert.ok(!other.includes('Block Acme'))
})
test('Job page: no Report or Block for the brand own posting', () => {
  const html = render(ui.job(), { session: signIn(BRAND), seed: jobSeed(true, false, { signed_in: true, own: true }) })
  assert.equal(count(html, 'aria-label="Job options"'), 0)
  assert.ok(!html.includes('Block Acme'))
  // viewer.own decides even when the session doesn't list the brand.
  const stale = render(ui.job(), { session: signIn({ ...BRAND, brand_id: null, brands: [] }), seed: jobSeed(true, false, { signed_in: true, own: true }) })
  assert.equal(count(stale, 'aria-label="Job options"'), 0)
})
