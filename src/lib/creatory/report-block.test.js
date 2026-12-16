// Tests for the report and block helpers and their api wrappers (Phase 10 card 2).
// Run: cd app && node --test src/lib/creatory/report-block.test.js src/components/creatory/ReportBlock.test.js
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import * as rb from './report-block.js'

test('reasons match report_content reason_code, filtered per kind', () => {
  assert.deepEqual(rb.REPORT_REASONS.map((r) => r.value), ['spam', 'harassment', 'fake_or_ai', 'not_owner', 'inappropriate', 'other'])
  assert.deepEqual(rb.TARGET_KINDS, ['message', 'submission', 'answer', 'profile', 'posting'])
  assert.deepEqual(rb.reasonsFor('message').map((r) => r.value), ['spam', 'harassment', 'inappropriate', 'other'])
  assert.ok(rb.reasonsFor('answer').some((r) => r.value === 'not_owner'))
  assert.ok(rb.reasonsFor('submission').some((r) => r.value === 'fake_or_ai'))
  assert.equal(rb.reasonsFor('nope').length, 6)
  for (const k of rb.TARGET_KINDS) assert.ok(rb.reasonsFor(k).every(Boolean), k)
  assert.equal(rb.reportTitle('posting'), 'Report this job')
  assert.equal(rb.NOTE_MAX, 1000)
})

test('only answers can be reported signed out', () => {
  assert.equal(rb.signedOutCanReport('answer'), true)
  for (const k of ['message', 'submission', 'profile', 'posting']) assert.equal(rb.signedOutCanReport(k), false)
})

test('reportPayload builds report_content input and trims the note', () => {
  assert.deepEqual(rb.reportPayload({ kind: 'message', id: 'm1', reason: 'spam' }), { target_kind: 'message', target_id: 'm1', reason_code: 'spam' })
  assert.deepEqual(rb.reportPayload({ kind: 'answer', id: 'a1', reason: 'not_owner', note: '  never owned it  ' }), { target_kind: 'answer', target_id: 'a1', reason_code: 'not_owner', note: 'never owned it' })
  assert.equal(rb.reportPayload({ kind: 'answer', id: 'a1', reason: 'other', note: 'x'.repeat(1500) }).note.length, 1000)
  assert.equal('note' in rb.reportPayload({ kind: 'profile', id: 'c1', reason: 'other', note: '   ' }), false)
  assert.equal(rb.reportPayload({ kind: 'profile', id: 'c1', reason: null }), null)
  assert.equal(rb.reportPayload({ kind: 'thing', id: 'c1', reason: 'spam' }), null)
  assert.equal(rb.reportPayload({ kind: 'profile', id: '', reason: 'spam' }), null)
  assert.equal(rb.reportPayload(), null)
  assert.equal(rb.reportDoneText({ ok: true, report_id: 'r1', updated: false }), 'Thanks. Creatory will look at it.')
  assert.equal(rb.reportDoneText({ ok: true, report_id: 'r1', updated: true }), 'Your report is updated.')
})

test('blockPayload uses the send_message shapes', () => {
  assert.deepEqual(rb.blockPayload({ conversation_id: 'cv1', brand_id: 'b1', creator_id: 'c1' }, 'brand'), { conversation_id: 'cv1', as: 'brand' })
  assert.deepEqual(rb.blockPayload({ brand_id: 'b1', creator_id: 'c1' }, 'creator'), { brand_id: 'b1', creator_id: 'c1', as: 'creator' })
  assert.equal(rb.blockPayload({ brand_id: 'b1' }, 'brand'), null)
  assert.equal(rb.blockPayload({ conversation_id: 'cv1' }, 'shopper'), null)
  assert.equal(rb.blockPayload(null, 'brand'), null)
})

test('block words', () => {
  assert.equal(rb.blockConfirmText('brand'), "They can't message you or send videos to your jobs. Your conversation closes.")
  assert.match(rb.blockConfirmText('creator'), /you can't send videos to their jobs/)
  assert.match(rb.unblockConfirmText(), /unless they blocked you too/)
  assert.equal(rb.blockDoneText('block', { ok: true, blocked: true }, 'Sam'), 'You blocked Sam.')
  assert.equal(rb.blockDoneText('unblock', { ok: true, blocked: false }, 'Sam'), 'You unblocked Sam.')
  // the other side's row is still there
  assert.equal(rb.blockDoneText('unblock', { ok: true, blocked: true }, 'Sam'), 'You unblocked Sam. They still have you blocked.')
})

// list_blocks rows: { brand_id, brand_name, creator_id, creator_name, by, mine, created_at }
const ROWS = [
  { brand_id: 'b1', brand_name: 'Acme', creator_id: 'c1', creator_name: 'Sam', by: 'brand', mine: true, created_at: '2026-12-01T00:00:00Z' },
  { brand_id: 'b1', brand_name: 'Acme', creator_id: 'c2', creator_name: 'Ana', by: 'creator', mine: false, created_at: '2026-12-02T00:00:00Z' },
  { brand_id: 'b1', brand_name: 'Acme', creator_id: 'c3', creator_name: null, by: 'brand', mine: true, created_at: '2026-12-03T00:00:00Z' },
]

test('blockedByMe reads only the caller side rows for the pair', () => {
  assert.equal(rb.blockedByMe(ROWS, { brand_id: 'b1', creator_id: 'c1' }), true)
  assert.equal(rb.blockedByMe(ROWS, { brand_id: 'b1', creator_id: 'c2' }), false)
  assert.equal(rb.blockedByMe(ROWS, { brand_id: 'b2', creator_id: 'c1' }), false)
  assert.equal(rb.blockedByMe(undefined, { brand_id: 'b1', creator_id: 'c1' }), false)
  assert.equal(rb.blockedByMe(ROWS, { conversation_id: 'cv1' }), false)
})

test('myBlocks lists own rows newest first, one per pair; otherName names the other side', () => {
  const mine = rb.myBlocks([...ROWS, { ...ROWS[0] }])
  assert.deepEqual(mine.map((r) => r.creator_id), ['c3', 'c1'])
  assert.deepEqual(rb.myBlocks(null), [])
  assert.equal(rb.otherName(ROWS[0], 'brand'), 'Sam')
  assert.equal(rb.otherName(ROWS[0], 'creator'), 'Acme')
  assert.equal(rb.otherName(ROWS[2], 'brand'), 'A creator')
  assert.equal(rb.otherName({}, 'creator'), 'A brand')
})

test('errors read in plain words', () => {
  assert.equal(rb.reportErrorText({ code: 'not_found' }), "We couldn't find that. It may have been removed.")
  assert.equal(rb.reportErrorText({ code: 'invalid_state', reason: 'own_content' }), "You can't report your own content.")
  assert.match(rb.reportErrorText({ code: 'rate_limited' }), /Try again tomorrow/)
  assert.equal(rb.reportErrorText({ code: 'unauthorized' }), 'Sign in to report this.')
  assert.equal(rb.reportErrorText({ code: 'unauthenticated' }), 'Sign in to report this.')
  assert.equal(rb.reportErrorText({ code: 'invalid_state', reason: 'blocked' }), 'One of you blocked the other.')
  assert.equal(rb.reportErrorText({ code: 'temporary_failure', message: 'Network problem. Try again.' }), 'Network problem. Try again.')
  assert.equal(rb.reportErrorText(undefined), 'Something went wrong. Try again.')
  assert.equal(rb.blockErrorText({ code: 'not_found' }), "We couldn't find them.")
  assert.match(rb.blockErrorText({ code: 'rate_limited' }), /Try again tomorrow/)
  assert.equal(rb.blockedText({ code: 'invalid_state', reason: 'blocked' }), "One of you blocked the other, so you can't do this.")
  assert.equal(rb.blockedText({ code: 'invalid_state', reason: 'own_content' }), null)
  assert.equal(rb.blockedText(null), null)
})

test('canReport hides Report on the caller own content', () => {
  const creator = { role: 'creator', creator_id: 'c1', brand_id: null, brands: [] }
  const brand = { role: 'brand', creator_id: null, brand_id: 'b1', brands: [{ brand_id: 'b1' }, { brand_id: 'b2' }] }
  assert.equal(rb.canReport(null, { creator_id: 'c1' }), true)
  assert.equal(rb.canReport(creator, { creator_id: 'c1' }), false)
  assert.equal(rb.canReport(creator, { creator_id: 'c2' }), true)
  assert.equal(rb.canReport(brand, { brand_id: 'b2' }), false)
  assert.equal(rb.canReport(brand, { brand_id: 'b3' }), true)
  assert.equal(rb.canReport(brand, { mine: true }), false)
  assert.equal(rb.canReport(creator, {}), true)
  assert.equal(rb.canReport(creator), true)
  assert.deepEqual([...rb.ownBrandIds(brand)], ['b1', 'b2'])
  assert.deepEqual([...rb.ownBrandIds(undefined)], [])
})

// ---------- api.js: each method calls the Base44 function of the same name ----------
const src = fileURLToPath(new URL('../..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'creatory-report-api-'))
after(() => rmSync(dir, { recursive: true, force: true }))

async function loadApi() {
  const out = join(dir, 'api.mjs')
  await build({
    entryPoints: [join(src, 'lib/creatory/api.js')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
    logLevel: 'silent',
    define: { 'import.meta.env': '{}' },
    plugins: [
      {
        name: 'stubs',
        setup(b) {
          b.onResolve({ filter: /^@\/api\/base44Client$/ }, () => ({ path: 'base44Client', namespace: 'stub' }))
          b.onResolve({ filter: /^\.\/demo$/ }, () => ({ path: 'demo', namespace: 'stub' }))
          b.onLoad({ filter: /^base44Client$/, namespace: 'stub' }, () => ({
            contents: `export const base44 = { functions: { invoke: (name, payload) => globalThis.__invoke(name, payload) } }`,
            loader: 'js',
          }))
          b.onLoad({ filter: /^demo$/, namespace: 'stub' }, () => ({ contents: `export const demoEnabled = () => false; export const stripDemo = () => { throw new Error('stripped') }`, loader: 'js' }))
        },
      },
    ],
  })
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  return (await import(pathToFileURL(out).href)).api
}

test('api: report and block methods call the matching functions, unwrap data and are never demo-stripped', async () => {
  const api = await loadApi()
  const calls = []
  globalThis.__invoke = async (name, payload) => {
    calls.push([name, payload])
    return { data: { data: { ok: true, name } } }
  }
  const expected = { reportContent: 'report_content', blockUser: 'block_user', unblockUser: 'unblock_user', listBlocks: 'list_blocks' }
  for (const [method, fn] of Object.entries(expected)) {
    assert.equal(typeof api[method], 'function', method)
    const out = await api[method]({ x: 1 })
    assert.deepEqual(out, { ok: true, name: fn })
    assert.deepEqual(calls.at(-1), [fn, { x: 1 }])
  }
})

test('api: errors keep code and reason so the screens can say what happened', async () => {
  const api = await loadApi()
  globalThis.__invoke = async () => {
    throw { response: { data: { code: 'invalid_state', reason: 'own_content', message: "You can't report your own content." } } }
  }
  await assert.rejects(api.reportContent({}), (err) => err.code === 'invalid_state' && err.reason === 'own_content')
  globalThis.__invoke = async () => {
    throw { response: { data: { code: 'rate_limited', message: 'Too many.' } } }
  }
  await assert.rejects(api.blockUser({}), (err) => err.code === 'rate_limited' && rb.blockErrorText(err).includes('tomorrow'))
  globalThis.__invoke = async () => {
    throw new Error('offline')
  }
  await assert.rejects(api.listBlocks({}), (err) => err.code === 'temporary_failure')
})
