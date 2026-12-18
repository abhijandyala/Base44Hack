// Phase 10 card 5: the legal DRAFT pages, the accept card on the top-up and upload screens and
// the one-time prompt, rendered with react-dom/server (session, router and Base44 client
// stubbed). The .md drafts are the real files in app/src/legal.
// Run: cd app && node --test src/components/creatory/legal/Legal.test.js
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { legalTextsPlugin } from '../../../legal/esbuild-plugin.js'

const src = fileURLToPath(new URL('../../..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'creatory-legal-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const ENTRY = `
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LegalPage, splitTables } from '@/components/creatory/legal/LegalPage'
import { LegalAcceptCard, TermsPrompt } from '@/components/creatory/legal/LegalAccept'
import { ApplyWithVideo } from '@/components/creatory/creator/ApplyWithVideo'
import { LegalFooter } from '@/components/creatory/shell'
export * as legal from '@/legal/legal'
export { splitTables }
export function render(node, { session = SIGNED_OUT, path = '/' } = {}) {
  globalThis.__session = session
  globalThis.__path = path
  const qc = new QueryClient()
  return renderToString(<QueryClientProvider client={qc}>{node}</QueryClientProvider>)
}
const SIGNED_OUT = { user: null, isSignedIn: false, ready: true, refresh: async () => null }
export const ui = {
  page: (doc, text) => <LegalPage doc={doc} text={text} />,
  card: (props) => <LegalAcceptCard {...props} />,
  prompt: () => <TermsPrompt />,
  apply: () => <ApplyWithVideo viewer={{ ownership_id: 'o1', my_submission: null }} posting={{ id: 'p1' }} />,
  retry: (status) => <ApplyWithVideo viewer={{ ownership_id: 'o1', my_submission: { id: 's1', status, problems: [] } }} posting={{ id: 'p1' }} />,
  footer: () => <LegalFooter />,
}
`
const STUBS = {
  session: `export const useSession = () => globalThis.__session; export const homeFor = () => '/'`,
  router: `
    import { createElement } from 'react'
    export const Link = ({ to, children, activeProps, activeOptions, search, params, ...rest }) => createElement('a', { href: params?.doc ? to.replace('$doc', params.doc) : to, ...rest }, children)
    export const Outlet = () => null
    export const useNavigate = () => () => {}
    export const useRouterState = ({ select } = {}) => (select ? select({ location: { pathname: globalThis.__path } }) : {})
  `,
  base44Client: `export const base44 = { functions: { invoke: async () => { throw new Error('no network in tests') } } }`,
}

let render, ui, legal, splitTables
before(async () => {
  const out = join(dir, 'legal.mjs')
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
          b.onResolve({ filter: /^@\/api\/base44Client$/ }, () => ({ path: 'base44Client', namespace: 'stub' }))
          b.onResolve({ filter: /^@tanstack\/react-router$/ }, () => ({ path: 'router', namespace: 'stub' }))
          b.onResolve({ filter: /^@\// }, async (args) => b.resolve('./' + args.path.slice(2), { resolveDir: src, kind: args.kind }))
          b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: STUBS[args.path], loader: 'js', resolveDir: src }))
        },
      },
      legalTextsPlugin,
    ],
  })
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  ;({ render, ui, legal, splitTables } = await import(pathToFileURL(out).href))
})

const V = {
  terms: 'terms-v1-draft-2026-12',
  privacy: 'privacy-v1-draft-2026-12',
  creator: 'creator-v1-draft-2026-12',
  brand: 'brand-v1-draft-2026-12',
}
const signedIn = (user) => ({ user, isSignedIn: true, ready: true, refresh: async () => null })
const status = (accepted = {}, brand_accepted = []) => ({ versions: { ...V }, accepted: { terms: false, privacy: false, creator: false, ...accepted }, brand_accepted })
const BRAND = (legalStatus) => ({ id: 'u1', role: 'brand', brand_id: 'b1', method: 'base44', legal: legalStatus })
const CREATOR = (legalStatus) => ({ id: 'u2', role: 'creator', creator_id: 'c1', method: 'base44', legal: legalStatus })

const TEXT = {}
test('versions and texts: four DRAFT ids, every draft loaded and bannered', async () => {
  assert.deepEqual(legal.LEGAL_VERSIONS, V)
  for (const d of ['terms', 'privacy', 'creator', 'brand']) {
    const text = (TEXT[d] = await legal.loadLegalText(d))
    assert.ok(text && text.length > 1000, `${d} text loaded`)
    assert.ok(text.startsWith('# DRAFT FOR LAWYER REVIEW'), `${d} starts with the banner`)
    assert.ok(text.includes(V[d]), `${d} names its own version id`)
  }
  assert.equal(await legal.loadLegalText('license'), null)
  assert.equal(await legal.loadLegalText('__proto__'), null)
  assert.equal(legal.BRAND_SCHEDULE.version, 'v1-draft-2026-12')
  assert.equal(legal.DRAFT_BANNER, 'DRAFT FOR LAWYER REVIEW — NOT LEGAL ADVICE — NOT IN FORCE')
})

test('acceptInput, missingDocs, isTermsOutdated', () => {
  assert.deepEqual(legal.acceptInput(['terms', 'brand'], 'b1'), { terms_version: V.terms, brand_version: V.brand, brand_id: 'b1' })
  assert.deepEqual(legal.acceptInput(['terms', 'creator'], 'b1'), { terms_version: V.terms, creator_version: V.creator })
  assert.deepEqual(legal.missingDocs(BRAND(status()), ['terms', 'brand'], { brand_id: 'b1' }), ['terms', 'brand'])
  assert.deepEqual(legal.missingDocs(BRAND(status({ terms: true }, ['b2'])), ['terms', 'brand'], { brand_id: 'b1' }), ['brand'])
  assert.deepEqual(legal.missingDocs(BRAND(status({ terms: true }, ['b1'])), ['terms', 'brand'], { brand_id: 'b1' }), [])
  // The server moved on to a newer version than this build knows: ask again.
  assert.deepEqual(legal.missingDocs(BRAND({ ...status({ terms: true }), versions: { ...V, terms: 'terms-v2' } }), ['terms']), ['terms'])
  assert.deepEqual(legal.missingDocs(null, ['terms']), [])
  assert.deepEqual(legal.missingDocs({ method: 'demo' }, ['terms']), [], 'demo sessions are never asked')
  assert.deepEqual(legal.missingDocs({ method: 'base44', legal: null }, ['terms']), [], 'no legal block yet: nothing shown')
  // staleDocs: the server is at another version than this build: a reload, not an accept button.
  assert.deepEqual(legal.staleDocs(BRAND({ ...status({ terms: true }), versions: { ...V, terms: 'terms-v2' } }), ['terms', 'brand']), ['terms'])
  assert.deepEqual(legal.staleDocs(BRAND(status()), ['terms', 'brand']), [])
  assert.deepEqual(legal.staleDocs({ method: 'demo', legal: { versions: { terms: 'x' } } }, ['terms']), [])
  assert.ok(legal.isTermsOutdated({ code: 'invalid_input', reason: 'terms_outdated' }))
  assert.ok(!legal.isTermsOutdated({ code: 'invalid_input', reason: null }))
})

test('splitTables: GFM tables come out as tables, the rest stays markdown', () => {
  const blocks = splitTables('Intro\n\n| A | B |\n|---|---|\n| 1 | x \\| y |\n| 2 | z |\n\nAfter')
  assert.deepEqual(blocks.map((b) => b.kind), ['md', 'table', 'md'])
  assert.deepEqual(blocks[1].head, ['A', 'B'])
  assert.deepEqual(blocks[1].rows, [['1', 'x | y'], ['2', 'z']])
  assert.ok(splitTables(TEXT.privacy).some((b) => b.kind === 'table'), 'the privacy draft has a table')
})

test('legal pages: banner, title, version; the brand page carries the license as Schedule A', () => {
  for (const d of ['terms', 'privacy', 'creator', 'brand']) {
    const html = render(ui.page(d, TEXT[d]))
    assert.ok(html.includes('DRAFT FOR LAWYER REVIEW — NOT LEGAL ADVICE — NOT IN FORCE'), `${d}: banner`)
    assert.ok(html.includes(V[d]), `${d}: version`)
    assert.ok(html.includes(legal.LEGAL_DOCS[d].title), `${d}: title`)
    for (const k of ['terms', 'privacy', 'creator', 'brand']) assert.ok(html.includes(`href="/legal/${k}"`), `${d}: links to ${k}`)
    assert.ok(!html.includes('I accept the terms of service'), `${d}: signed out, no accept card`)
    assert.ok(!/<script/i.test(html), `${d}: no raw HTML from the markdown`)
    assert.ok(!html.includes('node="'), `${d}: react-markdown's node prop stays off the DOM`)
  }
  const brand = render(ui.page('brand', TEXT.brand))
  assert.ok(brand.includes('Schedule A: Video license') && brand.includes('v1-draft-2026-12'))
  assert.ok(render(ui.page('privacy', TEXT.privacy)).includes('<table'), 'privacy tables render as tables')
  assert.ok(render(ui.page('creator', null)).includes('This draft isn’t ready yet.'), 'a missing draft says so')
  const signed = render(ui.page('terms', TEXT.terms), { session: signedIn(BRAND(status())) })
  assert.ok(signed.includes('I accept the terms of service and privacy policy'), 'signed in, not accepted: accept card beside the text')
})

test('hostile markdown: raw HTML is escaped, javascript: links are dropped', () => {
  const hostile = '<script>x</script> <img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](JaVaScRiPt:alert(2))\n\n| A | B |\n|---|---|\n| <script>y</script> | [c](javascript:alert(3)) |'
  const html = render(ui.page('terms', hostile))
  assert.ok(!/<script/i.test(html), 'no script element')
  assert.ok(!/<img/i.test(html), 'no img element')
  assert.ok(!/<[a-z][^>]*\son[a-z]+=/i.test(html), 'no event-handler attribute on any element')
  assert.ok(!/href="\s*javascript:/i.test(html), 'no javascript: href')
  assert.ok(html.includes('&lt;script&gt;'), 'the raw HTML shows as text')
  assert.ok(!html.includes('node="'), 'no node prop on the DOM')
})

test('accept card: top-up needs terms + brand agreement for this brand', () => {
  const html = render(ui.card({ documents: ['terms', 'brand'], brand_id: 'b1', heading: 'Accept the terms to add money' }), { session: signedIn(BRAND(status())) })
  assert.ok(html.includes('Accept the terms to add money') && html.includes('href="/legal/terms"') && html.includes('href="/legal/brand"') && html.includes('target="_blank"'))
  assert.ok(html.includes('I accept the terms of service and brand agreement'))
  const half = render(ui.card({ documents: ['terms', 'brand'], brand_id: 'b1' }), { session: signedIn(BRAND(status({ terms: true }))) })
  assert.ok(half.includes('href="/legal/brand"') && !half.includes('href="/legal/terms"'), 'only what is missing')
  assert.equal(render(ui.card({ documents: ['terms', 'brand'], brand_id: 'b1' }), { session: signedIn(BRAND(status({ terms: true }, ['b1']))) }), '')
  assert.equal(render(ui.card({ documents: ['terms', 'brand'], brand_id: 'b1' }), { session: signedIn({ method: 'demo', role: 'brand' }) }), '')
  // The server is at a newer version than this page: reload, never an accept button that can't work.
  const stale = render(ui.card({ documents: ['terms', 'brand'], brand_id: 'b1' }), { session: signedIn(BRAND({ ...status(), versions: { ...V, brand: 'brand-v2-draft' } })) })
  assert.ok(stale.includes('Reload') && !stale.includes('I accept'), 'stale version: reload')
})

test('apply with a video: the accept card first, then the button', () => {
  const before = render(ui.apply(), { session: signedIn(CREATOR(status())) })
  assert.ok(before.includes('Accept the terms to apply') && before.includes('href="/legal/creator"') && !before.includes('Apply with a video'))
  const afterAccept = render(ui.apply(), { session: signedIn(CREATOR(status({ terms: true, privacy: true, creator: true }))) })
  assert.ok(afterAccept.includes('Apply with a video') && !afterAccept.includes('Accept the terms'))
  // A new attempt (retry_submission) needs them too, after a failed check or a change request.
  for (const st of ['failed_check', 'changes_requested']) {
    const retry = render(ui.retry(st), { session: signedIn(CREATOR(status())) })
    assert.ok(retry.includes('Accept the terms to send a new video') && retry.includes('href="/legal/creator"') && !retry.includes('Try again') && !retry.includes('Send a new video</button'), `${st}: accept card instead of the retry button`)
    assert.ok(retry.includes('Withdraw'), `${st}: withdrawing needs no acceptance`)
    const ok = render(ui.retry(st), { session: signedIn(CREATOR(status({ terms: true, privacy: true, creator: true }))) })
    assert.ok((ok.includes('Try again') || ok.includes('Send a new video')) && !ok.includes('Accept the terms'), `${st}: accepted, the retry button`)
  }
})

test('one-time prompt: signed in and outdated only, never on the legal pages', () => {
  const html = render(ui.prompt(), { session: signedIn(CREATOR(status())) })
  assert.ok(html.includes('role="dialog"') && html.includes('href="/legal/terms"') && html.includes('href="/legal/privacy"') && html.includes('I accept'))
  assert.equal(render(ui.prompt(), { session: signedIn(CREATOR(status({ terms: true, privacy: true }))) }), '')
  assert.equal(render(ui.prompt()), '', 'signed out')
  assert.equal(render(ui.prompt(), { session: signedIn({ method: 'demo', role: 'creator' }) }), '', 'demo')
  assert.equal(render(ui.prompt(), { session: signedIn(CREATOR(status())), path: '/legal/terms' }), '', 'on a legal page')
  const stale = render(ui.prompt(), { session: signedIn(CREATOR({ ...status(), versions: { ...V, terms: 'terms-v2-draft' } })) })
  assert.ok(stale.includes('Reload') && !stale.includes('I accept'), 'stale version: reload, not accept')
})

test('footer links every draft', () => {
  const html = render(ui.footer())
  for (const d of ['terms', 'privacy', 'creator', 'brand']) assert.ok(html.includes(`href="/legal/${d}"`))
})
