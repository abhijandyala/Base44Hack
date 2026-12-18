// Tests for the admin page helpers and the admin api wrappers.
// Run: cd app && node --test src/lib/creatory/admin.test.js src/components/creatory/admin/AdminPage.test.js
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import * as admin from './admin.js'

test('parseTab: known tabs pass, anything else opens Checks', () => {
  for (const t of admin.TABS) assert.equal(admin.parseTab(t.value), t.value)
  assert.equal(admin.parseTab('ownership'), 'ownership')
  assert.equal(admin.parseTab(undefined), 'checks')
  assert.equal(admin.parseTab('watch'), 'checks')
  assert.equal(admin.parseTab(['money']), 'checks')
  assert.deepEqual(admin.TABS.map((t) => t.label), ['Checks', 'Ownership', 'Reports', 'Disputes', 'Money', 'People'])
})

test('tabCount reads admin_list_queue counts by queue name; People has none', () => {
  const counts = { checks_needing_review: 3, ownership: 0, reports: 7, disputes: 2, payout_holds: 1 }
  assert.equal(admin.tabCount(counts, 'checks'), 3)
  assert.equal(admin.tabCount(counts, 'ownership'), 0)
  assert.equal(admin.tabCount(counts, 'reports'), 7)
  assert.equal(admin.tabCount(counts, 'disputes'), 2)
  assert.equal(admin.tabCount(counts, 'money'), 1)
  assert.equal(admin.tabCount(counts, 'people'), null)
  assert.equal(admin.tabCount(undefined, 'checks'), null)
  assert.equal(admin.tabCount({ checks_needing_review: 'x' }, 'checks'), null)
})

test('usd and dollarsToCents', () => {
  assert.equal(admin.usd(1250), '$12.50')
  assert.equal(admin.usd(-500), '−$5.00')
  assert.equal(admin.usd(undefined), '—')
  assert.equal(admin.dollarsToCents('12.50'), 1250)
  assert.equal(admin.dollarsToCents('$1,200'), 120000)
  assert.equal(admin.dollarsToCents(' 7 '), 700)
  assert.equal(admin.dollarsToCents('0'), null)
  assert.equal(admin.dollarsToCents('-5'), null)
  assert.equal(admin.dollarsToCents('1.234'), null)
  assert.equal(admin.dollarsToCents('abc'), null)
  assert.equal(admin.dollarsToCents(null), null)
})

test('flagged check items read in plain words', () => {
  assert.equal(admin.flaggedItemText({ criterion: 'safe_content', reason_code: 'unsafe_content', confidence: 1, evidence: { quote: 'violence' } }), 'May not be safe to show (100%): violence')
  assert.equal(admin.flaggedItemText({ criterion: 'not_ai_generated', reason_code: 'likely_ai_generated', confidence: 0.82, answer: 'yes' }), 'Looks AI-generated (82%)')
  assert.equal(admin.flaggedItemText({ criterion: 'not_ai_generated', reason_code: 'likely_ai_generated', confidence: 0.4, answer: 'unsure' }), 'Might be AI-generated (40%)')
  assert.equal(admin.flaggedItemText({ criterion: 'product_visible', label: 'Product visible', reason_code: null, confidence: 0, evidence: {} }), 'Product visible')
  assert.equal(admin.flaggedItemText(null), '')
  // admin_list_queue's flagOut shape
  const out = { criterion: 'not_ai_generated', label: 'Not AI-generated', reason_code: 'likely_ai_generated', plain: 'The AI thinks this video may be AI-made.', answer: 'yes', confidence: 0.9, evidence: {} }
  assert.equal(admin.flaggedItemText(out), 'Looks AI-generated (90%)')
  assert.equal(admin.flaggedItemText({ criterion: 'safe_content', label: 'Safe to show', reason_code: null, answer: null, confidence: 0.7, evidence: { quote: 'a knife' } }), 'May not be safe to show (70%): a knife')
  assert.equal(admin.flaggedItemText({ criterion: 'brand_rule', label: 'Brand rule', reason_code: null, confidence: 0, evidence: {} }), 'Brand rule')
})

test('check fail confirm says what the creator is told', () => {
  const text = admin.checkFailConfirm({ creator: { id: 'c1', name: 'Sam', user_id: 'u1' } }, 'likely_ai_generated')
  assert.match(text, /failed check/)
  assert.match(text, /Sam is told: "This video looks AI-generated\. Film it yourself with your own item\."/)
  assert.match(admin.checkFailConfirm({}, 'unsafe_content'), /The creator is told: "This video can't be shown on Creatory\."/)
})

test('playbackFor plays the queue item preview as is', () => {
  // admin_list_queue's checkItems: preview (or null) and preview_url = preview?.url
  const preview = { kind: 'hls', url: 'https://x/p.m3u8', poster: 'https://x/p.jpg' }
  assert.equal(admin.playbackFor({ preview, preview_url: preview.url }), preview)
  assert.equal(admin.playbackFor({ preview: null, preview_url: null }), null)
  assert.equal(admin.playbackFor(null), null)
})

test('reports: resolutions, confirm text per target, dispute refunds only for paid videos', () => {
  assert.deepEqual(admin.RESOLUTIONS.map((r) => r.value), ['dismissed', 'content_removed', 'user_suspended'])
  assert.deepEqual(admin.RESOLUTIONS.filter((r) => r.destructive).map((r) => r.value), ['content_removed', 'user_suspended'])
  assert.match(admin.resolutionConfirm({ target_kind: 'message' }, 'content_removed'), /Removed by Creatory/)
  assert.match(admin.resolutionConfirm({ target_kind: 'answer' }, 'content_removed'), /never be published again/)
  assert.match(admin.resolutionConfirm({ target_kind: 'posting' }, 'content_removed'), /posting closes/)
  // targetSummary's who is an object
  const byWho = admin.resolutionConfirm({ target_kind: 'message', target: { who: { kind: 'creator', id: 'c1', name: 'Sam', user_id: 'u1' } } }, 'user_suspended')
  assert.match(byWho, /^Sam is suspended/)
  assert.doesNotMatch(byWho, /object Object/)
  assert.match(admin.resolutionConfirm({ target: { who: null } }, 'user_suspended'), /^The owner of this content is suspended/)
  assert.match(admin.resolutionConfirm({}, 'dismissed'), /nothing else changes/)

  // targetSummary's shape for a submission or answer target
  const target = (over) => ({ kind: 'submission', id: 's1', found: true, who: { kind: 'creator', id: 'c1', name: 'Sam', user_id: 'u1' }, what: 'Video for "Is it warm?"', link: null, status: 'approved', submission_id: 's1', money_state: 'clearing', can_refund: true, preview_url: null, ...over })
  const paidVideo = { target_kind: 'submission', target_id: 's1', target: target() }
  assert.equal(admin.disputeSubmissionId(paidVideo), 's1')
  assert.equal(admin.canRefundToWallet(paidVideo), true)
  assert.match(admin.refundToWalletConfirm(), /^The video's price and fee go back to the brand's wallet/)
  // admin_refund_to_wallet answers { ok, reversed_cents }
  assert.equal(admin.refundToWalletDone({ ok: true, reversed_cents: 2400 }), '$24.00 went back to the brand wallet')
  assert.equal(admin.refundToWalletDone({ ok: true, reversed_cents: 0 }), 'Refunded to the brand wallet')
  // a target that's gone has no submission_id: no refund
  assert.equal(admin.disputeSubmissionId({ target_kind: 'submission', target_id: 's1', target: { kind: 'submission', id: 's1', found: false, who: null } }), null)
  // already refunded, still approved: the backend says no, so no button
  assert.equal(admin.canRefundToWallet({ ...paidVideo, target: target({ money_state: 'reversed', can_refund: false }) }), false)
  // paid by hand (funding manual)
  assert.equal(admin.canRefundToWallet({ ...paidVideo, target: target({ can_refund: false }) }), false)
  assert.equal(admin.canRefundToWallet({ target_kind: 'submission', target_id: 's1', target: target({ status: 'ready', can_refund: false }) }), false)
  // an answer target carries the answer's status, not the submission's
  const answer = { target_kind: 'answer', target_id: 'a1', target: target({ kind: 'answer', id: 'a1', status: 'published', submission_id: 's2', link: '/answers/a1' }) }
  assert.equal(admin.disputeSubmissionId(answer), 's2')
  assert.equal(admin.canRefundToWallet(answer), true)
  assert.equal(admin.canRefundToWallet({ target_kind: 'answer', target_id: 'a1', target: { status: 'published', can_refund: true } }), false)
  assert.equal(admin.canRefundToWallet({ target_kind: 'message', target_id: 'm1', target: { status: 'visible', can_refund: true } }), false)
  assert.equal(admin.reportReasonLabel('not_owner'), "Doesn't own the item")
  assert.equal(admin.reportReasonLabel('nope'), 'Report')
})

test('money and people confirm texts say what will happen', () => {
  assert.match(admin.switchConfirm('payouts', true), /No payouts go out/)
  assert.match(admin.switchConfirm('payouts', false), /start again/)
  assert.match(admin.switchConfirm('topups', true), /No brand can add money/)
  assert.match(admin.refundToCardConfirm('Acme', 5000), /^\$50\.00 is taken from Acme's wallet .* can't be undone\.$/)
  // overview()'s reservation shape: posting nested
  const draft = { posting_id: 'p1', brand_id: 'b1', cents: 3000, brand_name: 'Acme', posting: { id: 'p1', title: 'Mug', status: 'draft' }, can_give_back: true }
  assert.match(admin.giveBackConfirm(draft), /\$30\.00 set aside for "Mug" goes back to Acme's wallet\. The draft is cancelled first\./)
  assert.doesNotMatch(admin.giveBackConfirm({ ...draft, posting: { id: 'p1', title: 'Mug', status: 'closed' } }), /draft/)
  assert.match(admin.giveBackConfirm({ cents: 3000, posting: null }), /"this posting" goes back to the brand's wallet\.$/)
  assert.match(admin.holdConfirm('Sam', true), /Sam gets no payouts/)
  assert.match(admin.userStatusConfirm({ user: { email: 'a@b.co' } }, 'suspended'), /^a@b\.co is suspended/)
  assert.match(admin.userStatusConfirm({ user: { full_name: 'Ana' } }, 'active'), /payout holds stay/)
  assert.match(admin.brandMoneyConfirm({ name: 'Acme' }, true), /Acme can add real money/)
  assert.match(admin.brandMoneyConfirm({ name: 'Acme' }, false), /no longer add real money/)
  assert.equal(admin.noteOk('  '), false)
  assert.equal(admin.noteOk('why'), true)
  assert.equal(admin.noteOk(undefined), false)
})

test('text limits match the backend', () => {
  assert.equal(admin.NOTE_MAX, 500)
  assert.equal(admin.REASON_MAX, 300)
})

test('newRefundKey fits the backend key pattern and differs each time', () => {
  const KEY_RE = /^[A-Za-z0-9:_-]{8,100}$/
  const a = admin.newRefundKey()
  const b = admin.newRefundKey()
  assert.match(a, KEY_RE)
  assert.match(a, /^card_/)
  assert.notEqual(a, b)
})

test('refund to card answers and failures in plain words', () => {
  // moneyAction refund_to_card: { refund_id, status, repeated }
  assert.equal(admin.refundToCardDone({ refund_id: 'rf1', status: 'pending', repeated: false }), 'Refund started')
  assert.equal(admin.refundToCardDone({ refund_id: 'rf1', status: 'settled', repeated: false }), 'Refunded to card')
  assert.match(admin.refundToCardDone({ refund_id: 'rf1', status: 'failed', repeated: false }), /didn't go through/)
  assert.equal(admin.refundToCardDone({ refund_id: 'rf1', status: 'settled', repeated: true }), 'Same refund as before: nothing new was sent')
  assert.equal(admin.refundUnconfirmed({ code: 'temporary_failure', reason: 'payments_unconfirmed' }), true)
  assert.equal(admin.refundUnconfirmed({ code: 'temporary_failure', reason: 'payments_unreachable' }), false)
  assert.equal(admin.refundUnconfirmed({ code: 'invalid_state', reason: 'payments_unconfirmed' }), false)
  // Railway's Finding
  assert.equal(admin.findingText({ check: 'stripe_short', severity: 'critical', message: 'Stripe holds less than we owe.' }), 'Stripe holds less than we owe.')
  assert.equal(admin.findingText({ check: 'ledger_total', severity: 'warning' }), 'ledger total')
})

test('brandOptions lists each named brand once', () => {
  const m = { reservations: [{ posting_id: 'p1', brand_id: 'b1', cents: 100, brand_name: 'Acme' }], refunds: [{ id: 'rf1', brand_id: 'b1', brand_name: 'Acme' }, { id: 'rf2', brand_id: 'b2', brand_name: null }] }
  assert.deepEqual(admin.brandOptions(m), [{ id: 'b1', name: 'Acme' }, { id: 'b2', name: 'b2' }])
  assert.deepEqual(admin.brandOptions(undefined), [])
})

// ---------- api.js: each admin method calls the Base44 function of the same name ----------
const src = fileURLToPath(new URL('../..', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'creatory-admin-api-'))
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
          b.onLoad({ filter: /^demo$/, namespace: 'stub' }, () => ({ contents: `export const demoEnabled = () => true; export const stripDemo = (x) => x`, loader: 'js' }))
        },
      },
    ],
  })
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  return (await import(pathToFileURL(out).href)).api
}

test('api: admin methods call the matching admin functions and unwrap data', async () => {
  const api = await loadApi()
  const calls = []
  globalThis.__invoke = async (name, payload) => {
    calls.push([name, payload])
    return { data: { data: { ok: true, name } } }
  }
  const expected = {
    adminListQueue: 'admin_list_queue',
    adminReviewCheck: 'admin_review_check',
    adminResolveReport: 'admin_resolve_report',
    adminRefundToWallet: 'admin_refund_to_wallet',
    adminSetPayoutHold: 'admin_set_payout_hold',
    adminSetUserStatus: 'admin_set_user_status',
    adminMoney: 'admin_money',
    adminSetBrandMoney: 'admin_set_brand_money',
  }
  for (const [method, fn] of Object.entries(expected)) {
    assert.equal(typeof api[method], 'function', method)
    const payload = { probe: method }
    assert.deepEqual(await api[method](payload), { ok: true, name: fn })
    assert.deepEqual(calls.at(-1), [fn, payload])
  }
})

test('api: admin errors come back as ApiError with code and reason', async () => {
  const api = await loadApi()
  globalThis.__invoke = async () => {
    const err = new Error('409')
    err.response = { data: { code: 'invalid_state', message: 'Already paid out', reason: 'not_clearing' } }
    throw err
  }
  await assert.rejects(api.adminRefundToWallet({ submission_id: 's1', note: 'x' }), (err) => err.code === 'invalid_state' && err.reason === 'not_clearing' && err.message === 'Already paid out')
  globalThis.__invoke = async () => {
    throw new Error('offline')
  }
  await assert.rejects(api.adminMoney({ action: 'overview' }), (err) => err.code === 'temporary_failure')
})

test('api: each admin action sends exactly the fields its function reads', async () => {
  const api = await loadApi()
  const calls = []
  globalThis.__invoke = async (name, payload) => {
    calls.push([name, payload])
    return { data: { data: { ok: true } } }
  }
  const sent = async (method, payload) => {
    await api[method](payload)
    return calls.at(-1)
  }
  const check = { submission_id: 's1', status: 'ready', posting: { id: 'p1', title: 'Mug', status: 'live' }, brand: { id: 'b1', name: 'Acme' }, creator: { id: 'c1', name: 'Sam', user_id: 'u1' }, flagged: [], preview: null }
  assert.deepEqual(await sent('adminReviewCheck', admin.checkReviewPayload(check, 'fail', { reason_code: 'likely_ai_generated', note: '  Rendered face  ' })), [
    'admin_review_check',
    { submission_id: 's1', decision: 'fail', reason_code: 'likely_ai_generated', note: 'Rendered face' },
  ])
  assert.deepEqual(await sent('adminReviewCheck', admin.checkReviewPayload(check, 'pass', { reason_code: 'unsafe_content', note: '' })), [
    'admin_review_check',
    { submission_id: 's1', decision: 'pass', note: 'Passed by a founder' },
  ])

  const report = { report_id: 'r1', target_kind: 'answer', target_id: 'a1', reason_code: 'not_owner', target: { kind: 'answer', who: { name: 'Sam' }, submission_id: 's2', can_refund: true } }
  for (const resolution of ['dismissed', 'content_removed', 'user_suspended']) {
    assert.deepEqual(await sent('adminResolveReport', admin.resolvePayload(report, resolution, ' Not theirs ')), ['admin_resolve_report', { report_id: 'r1', resolution, note: 'Not theirs' }])
  }
  assert.deepEqual(await sent('adminRefundToWallet', admin.refundToWalletPayload(report, ' Stolen kettle ')), ['admin_refund_to_wallet', { submission_id: 's2', note: 'Stolen kettle' }])

  const cents = admin.dollarsToCents('12.50')
  const [fn, payload] = await sent('adminMoney', admin.refundToCardPayload({ brand_id: ' b1 ', cents, reason: ' Asked for it back ', idempotency_key: 'card_abc12345' }))
  assert.equal(fn, 'admin_money')
  assert.deepEqual(payload, { action: 'refund_to_card', brand_id: 'b1', amount_cents: 1250, reason: 'Asked for it back', idempotency_key: 'card_abc12345' })
  assert.ok(Number.isSafeInteger(payload.amount_cents))

  assert.deepEqual(await sent('adminMoney', admin.switchPayload('payouts', true, 'Ledger off')), ['admin_money', { action: 'set_switch', key: 'payouts', paused: true, reason: 'Ledger off' }])
  assert.deepEqual(await sent('adminMoney', admin.giveBackPayload({ posting_id: 'p1', posting: { id: 'p1', status: 'draft' } })), ['admin_money', { action: 'give_back', posting_id: 'p1' }])
  assert.deepEqual(await sent('adminSetPayoutHold', admin.holdPayload('c1', true, 'Dispute open')), ['admin_set_payout_hold', { creator_id: 'c1', hold: true, reason: 'Dispute open' }])
  assert.deepEqual(await sent('adminSetUserStatus', admin.userStatusPayload('u1', 'suspended', 'Spam')), ['admin_set_user_status', { user_id: 'u1', status: 'suspended', note: 'Spam' }])
  assert.deepEqual(await sent('adminSetBrandMoney', admin.brandMoneyPayload('b1', true, 'Pilot')), ['admin_set_brand_money', { brand_id: 'b1', approved: true, note: 'Pilot' }])
})

test('remove content: confirm text follows what removeContent really does', () => {
  const sub = (status, over = {}) => ({ target_kind: 'submission', target_id: 's1', target: { kind: 'submission', found: true, status, submission_id: 's1', can_refund: false, who: { kind: 'creator', name: 'Sam' }, ...over } })
  for (const s of ['ready', 'changes_requested']) assert.match(admin.resolutionConfirm(sub(s), 'content_removed'), /failed check/)
  const approved = admin.resolutionConfirm(sub('approved'), 'content_removed')
  assert.match(approved, /answer page comes down/)
  assert.match(approved, /creator keeps the money/)
  assert.doesNotMatch(approved, /failed check/)
  assert.doesNotMatch(approved, /Refund to brand wallet/)
  assert.match(admin.resolutionConfirm(sub('approved', { can_refund: true }), 'content_removed'), /Refund to brand wallet/)
  for (const s of ['failed_check', 'rejected', 'checking']) assert.match(admin.resolutionConfirm(sub(s), 'content_removed'), /^Nothing changes on the video/)
  assert.match(admin.resolutionConfirm({ target_kind: 'submission', target: { found: false, status: null } }, 'content_removed'), /nothing changes/)
  // no target loaded: the general text
  assert.match(admin.resolutionConfirm({ target_kind: 'submission' }, 'content_removed'), /failed check/)
  const posting = (status) => ({ target_kind: 'posting', target: { kind: 'posting', found: true, status, who: { kind: 'brand', name: 'Acme', user_id: null } } })
  for (const s of ['open', 'paused', 'full']) assert.match(admin.resolutionConfirm(posting(s), 'content_removed'), /posting closes/)
  assert.match(admin.resolutionConfirm(posting('closed'), 'content_removed'), /nothing changes/)
})

test('suspend from a report: a brand target names the people, not the brand', () => {
  const posting = admin.resolutionConfirm({ target_kind: 'posting', target: { who: { kind: 'brand', id: 'b1', name: 'Acme', user_id: null } } }, 'user_suspended')
  assert.match(posting, /^Every owner of Acme is suspended, whole account/)
  assert.match(posting, /every other brand and creator profile/)
  const msg = admin.resolutionConfirm({ target_kind: 'message', target: { who: { kind: 'brand', id: 'b1', name: 'Acme', user_id: 'u9' } } }, 'user_suspended')
  assert.match(msg, /^The person who sent this message for Acme is suspended/)
  assert.doesNotMatch(msg, /^Acme is suspended/)
})

test('resolveDone: says when nothing changed', () => {
  assert.deepEqual(admin.resolveDone('dismissed', { effect: 'none' }), { tone: 'success', message: 'Report dismissed' })
  for (const effect of ['gone', 'submission_unchanged', 'posting_unchanged', 'unchanged']) {
    const d = admin.resolveDone('content_removed', { effect })
    assert.equal(d.tone, 'warning', effect)
    assert.match(d.message, /nothing changed/)
  }
  assert.match(admin.resolveDone('content_removed', { effect: 'submission_failed' }).message, /failed check/)
  assert.match(admin.resolveDone('content_removed', { effect: 'answer_removed' }).message, /answer page is down/)
  assert.match(admin.resolveDone('content_removed', { effect: 'message_removed' }).message, /message is removed/)
  assert.match(admin.resolveDone('content_removed', { effect: 'posting_closed' }).message, /posting is closed/)
  assert.match(admin.resolveDone('content_removed', { effect: 'posting_picking' }).message, /moved to picking/)
  assert.match(admin.resolveDone('user_suspended', { effect: 'suspended:2' }).message, /2 people suspended/)
  assert.equal(admin.resolveDone('user_suspended', { effect: 'suspended:1' }).tone, 'success')
  assert.equal(admin.resolveDone('content_removed', null).message, 'Report resolved')
})

test('userStatusDone: failed payout holds become a warning naming the profiles', () => {
  const person = { user: { id: 'u1' }, creator_profiles: [{ id: 'c1', first_name: 'Sam' }, { id: 'c2', first_name: 'Lee' }] }
  assert.deepEqual(admin.userStatusDone(person, 'suspended', { ok: true, changed: 3, details: { holds_failed: [] } }), { tone: 'success', message: 'Suspended', failed: [] })
  const d = admin.userStatusDone(person, 'suspended', { ok: true, changed: 3, details: { holds_failed: ['c2', 'cX'] } })
  assert.equal(d.tone, 'warning')
  assert.deepEqual(d.failed, ['c2', 'cX'])
  assert.equal(d.message, "Suspended, but payouts couldn't be held for: Creator Lee, creator profile cX. Hold them by hand.")
  assert.deepEqual(admin.userStatusDone(person, 'suspended', { ok: true }).failed, [])
  assert.deepEqual(admin.userStatusDone(person, 'active', { ok: true, details: { holds_failed: ['c1'] } }), { tone: 'success', message: 'Unsuspended', failed: [] })
  assert.equal(admin.holdsFailedText(person, []), '')
})

test('reportedBy: shows the reporter name, "A shopper" for signed-out, else someone', () => {
  assert.equal(admin.reportedBy({ reporter_name: 'A shopper' }), 'Reported by A shopper')
  assert.equal(admin.reportedBy({ reporter_name: 'Dana Lee' }), 'Reported by Dana Lee')
  assert.equal(admin.reportedBy({ reporter_name: null }), 'Reported by someone')
  assert.equal(admin.reportedBy({ reporter_name: '   ' }), 'Reported by someone')
  assert.equal(admin.reportedBy({}), 'Reported by someone')
  assert.equal(admin.reportedBy(undefined), 'Reported by someone')
})
