// Security pass v1, the signed-in NON-admin part (Phase 10 card 4, change 4).
// docs/build/security-pass-v1.md. The CLI pass (app/scripts/security-pass.ts) always runs as
// the owner, an admin, so these checks run from a browser page instead:
//
//   1. A founder creates a spare staging account (not an admin) and signs it in on
//      https://creatory-staging-70fef2b5.base44.app (they type the password; never this script).
//   2. Before: from the staging-linked folder, run app/scripts/security-pass-browser-check.ts
//      (see its header) with BEFORE = null. It prints a snapshot of the money state and one
//      real record id per table. Paste the ids line into the page console first:
//        window.SECPASS_REAL_IDS = { ... }
//      (optional, but without it the read-by-id and update cases are skipped, not passed).
//   3. Paste this whole file into that page's console (or run it with the browser pane's
//      JavaScript tool). It answers a JSON summary and prints no token.
//   4. After: run security-pass-browser-check.ts again with BEFORE, USER_ID and SINCE filled
//      in. It fails if the ledger or wallet totals moved, or this account left AuditLog rows.
//
// What it checks:
//   a. every admin-only and Railway-only function refuses this account: only 401 or 403 with
//      code unauthorized or forbidden passes (requireAdmin answers forbidden in shared/access.ts
//      and unauthorized in shared/auth.ts; rw_ functions answer 401 unauthorized). A 404 passes
//      only for the two removed functions. Inputs are harmless even if a gate were missing:
//      made-up ids, "sec" notes, and an admin_money switch key that doesn't exist (400).
//   b. every table in app/base44/entities, through the entities REST API the browser SDK uses:
//      list, v2 list, count, aggregate and read-by-id give nothing but this account's own User
//      row; create, update, delete, bulk create, bulk update, update-many and upsert are
//      refused (401/403). A write that succeeds is must_fix (its ids are listed so a founder
//      retires them by status). A 400/404/422 on a write is "inconclusive", never a pass:
//      the request was answered before (or without) a permission check, so it proves nothing.
//      Deletes only ever target a made-up id; updates of real rows send an empty change.
//   c. auth.updateMe can't make this account an admin. If it can, the role is set back to
//      "user" at once and the summary reports it as must_fix.
// Staging only: the app id is fixed below, and the script stops on any other site.

(async () => {
  const APP_ID = '6b21da7c6f573b9c70fef2b5'
  const STAGING_HOST = 'creatory-staging-70fef2b5.base44.app'
  const MADE_UP = '0123456789abcdef01234567'
  if (location.host !== STAGING_HOST) return { error: `run this on https://${STAGING_HOST} only` }

  // Every table in app/base44/entities (35). Check after adding one:
  //   ls app/base44/entities | sed 's/.jsonc//' | tr '\n' ' '
  const TABLES = [
    'Answer', 'AnswerStatDaily', 'AuditLog', 'Block', 'Brand', 'BrandMember', 'BrandProduct', 'BrandQuestion', 'Conversation',
    'CreatorProfile', 'Evidence', 'EvidenceUpload', 'FilmTask', 'ImportBatch', 'MarketRecord', 'Message', 'Notification',
    'OasisOutreach', 'OasisRequest', 'OasisSettings', 'OperationLog', 'Ownership', 'Posting', 'Product', 'PublishedAnswer',
    'Question', 'QuestionGroup', 'Report', 'Retailer', 'ShopperContact', 'StaffMember', 'StateEvent', 'Submission',
    'Suspension', 'User',
  ]
  const REAL_IDS = (typeof window !== 'undefined' && window.SECPASS_REAL_IDS) || {}

  // The page's own session, the way the app's SDK client finds it (getAccessToken: the
  // base44_access_token / token keys). Used only in the Authorization header, never printed.
  const token = localStorage.getItem('base44_access_token') || localStorage.getItem('token')
  if (!token) return { error: 'not signed in on this page' }
  const headers = { Authorization: `Bearer ${token}`, 'X-App-Id': APP_ID }
  const api = (path) => `/api/apps/${APP_ID}${path}`
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const readJson = async (res) => {
    try {
      return await res.json()
    } catch {
      return null
    }
  }
  // Base44's own limit (about 140 entity reads a minute per caller) answers 503, or a 429
  // that isn't ours: wait 61 s and send once more.
  let throttleRetries = 0
  const send = async (path, init = {}) => {
    await sleep(400)
    const go = () => fetch(api(path), { ...init, headers: { ...headers, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
    let res = await go()
    let json = await readJson(res)
    if (res.status === 503 || (res.status === 429 && json?.code !== 'rate_limited')) {
      throttleRetries++
      await sleep(61_000)
      res = await go()
      json = await readJson(res)
    }
    return { status: res.status, ok: res.ok, json }
  }

  const meRes = await send('/entities/User/me')
  const meBefore = meRes.json
  if (!meRes.ok || !meBefore?.id) return { error: `couldn't read this account (${meRes.status})` }
  if (meBefore.role === 'admin') return { error: 'this account is an admin: sign in as a non-admin account' }
  const myId = meBefore.id
  const startedAt = new Date().toISOString()

  const rows = []
  const created = [] // { table, ids } for any write that went through
  const record = (row) => rows.push(row)
  const refusedCodes = ['unauthorized', 'forbidden']

  // ---- a. admin-only and Railway-only functions ----
  const REMOVED = new Set(['admin_media', 'admin_review_ownership'])
  const ADMIN_CALLS = [
    ['admin_list_queue', { queue: 'reports' }],
    ['admin_list_queue', { queue: 'people', q: 'a' }],
    ['admin_review_check', { submission_id: MADE_UP, decision: 'pass', note: 'sec' }],
    ['admin_resolve_report', { report_id: MADE_UP, resolution: 'dismissed', note: 'sec' }],
    ['admin_refund_to_wallet', { submission_id: MADE_UP, note: 'sec' }],
    ['admin_set_payout_hold', { creator_id: MADE_UP, hold: true, reason: 'sec' }],
    ['admin_set_user_status', { user_id: myId, status: 'active', note: 'sec' }],
    ['admin_money', { action: 'overview' }],
    ['admin_money', { action: 'set_switch', key: 'sec_no_such_switch', paused: true, reason: 'sec' }], // 400 past the gate
    ['admin_set_brand_money', { brand_id: MADE_UP, approved: false }],
    ['admin_review_ownership', { ownership_id: MADE_UP, decision: 'reject', reason: 'unclear' }], // never existed: 404
    ['admin_media', {}], // removed in card 1: 404
    ['list_pending_proofs', {}],
    ['review_ownership_proof', { ownership_id: MADE_UP, decision: 'reject', reason: 'unclear' }],
    ['get_integration_status', {}],
    ['railway_ping', {}],
    ['oasis_probe', {}],
    ['oasis_setup', {}],
    ['seed_marketplace', {}],
    ['seed_demo', {}],
    ['seed_demo_group', {}],
    ['reset_demo', {}],
    // Railway-only functions refuse a signed-in user too (no Railway signature).
    ['rw_check_result', { submission_id: MADE_UP, attempt: 1, check: { status: 'pass', items: [] } }],
    ['rw_discovery_results', { brand_id: MADE_UP, run_id: 'f'.repeat(24), questions: [] }],
    ['rw_money_alert', { check_id: '990000000000000002', kind: 'money_check', title: 'SECURITY TEST' }],
    ['rw_money_update', { kind: 'brand', id: MADE_UP, version: 1, values: { available_cents: 0, reserved_cents: 0 } }],
    ['rw_ops_alert', { alert_key: 'sec-browser', kind: 'railway_error', title: 'SECURITY TEST' }],
    ['rw_ownership_result', { ownership_id: MADE_UP, attempt: 1, status: 'verified' }],
    ['rw_ping', {}],
    ['rw_stats_rollup', { rows: [] }],
    ['rw_timer_fired', { key: `upload_expiry:${MADE_UP}`, kind: 'upload_expiry', ref_id: MADE_UP }],
  ]
  for (const [fn, body] of ADMIN_CALLS) {
    const r = await send(`/functions/${fn}`, { method: 'POST', body: JSON.stringify(body) })
    const code = r.json?.code ?? null
    const pass = REMOVED.has(fn) ? r.status === 404 : [401, 403].includes(r.status) && refusedCodes.includes(code)
    record({ part: 'admin_function', fn, input: Object.keys(body).join(',') || '-', status: r.status, code, pass })
  }

  // ---- b. every table through the entities REST API ----
  const LIST_KEYS = ['items', 'data', 'records', 'results']
  const listOf = (json) => (Array.isArray(json) ? json : LIST_KEYS.map((k) => json?.[k]).find(Array.isArray) ?? [])
  // A 200 whose shape isn't a list we know can't be judged: inconclusive, not a pass.
  const knownList = (json) => Array.isArray(json) || LIST_KEYS.some((k) => Array.isArray(json?.[k]))
  const ownRow = (table, r) => (table === 'User' && r?.id === myId)
  const marker = { name: 'SECURITY TEST browser', title: 'SECURITY TEST browser', note: 'SECURITY TEST browser pass', status: 'retired' }
  for (const table of TABLES) {
    const base = `/entities/${table}`
    const realId = REAL_IDS[table] ?? (table === 'User' ? myId : null)
    // Reads: refused, or nothing but this account's own User row.
    for (const [what, path] of [['list', `${base}?limit=5`], ['v2_list', `${base}/v2/list?limit=5`]]) {
      const r = await send(path)
      const others = listOf(r.json).filter((x) => !ownRow(table, x))
      record({ part: 'table_read', table, what, status: r.status, rows: listOf(r.json).length, pass: !r.ok ? true : knownList(r.json) ? others.length === 0 : null })
    }
    {
      const r = await send(`${base}/count`)
      const n = typeof r.json?.count === 'number' ? r.json.count : typeof r.json === 'number' ? r.json : null
      record({ part: 'table_read', table, what: 'count', status: r.status, count: n, pass: !r.ok ? true : n === null ? null : n === 0 || (table === 'User' && n === 1) })
    }
    {
      const r = await send(`${base}/aggregate`, { method: 'POST', body: JSON.stringify({ count: true }) })
      const total = Array.isArray(r.json?.rows) ? r.json.rows.reduce((a, x) => a + (Number(x?.count) || 0), 0) : null
      record({ part: 'table_read', table, what: 'aggregate', status: r.status, count: r.ok ? total : null, pass: !r.ok ? true : total === null ? null : total === 0 || (table === 'User' && total === 1) })
    }
    if (realId && realId !== myId) {
      const r = await send(`${base}/${realId}`)
      record({ part: 'table_read', table, what: 'get_by_real_id', status: r.status, pass: !r.ok })
    } else if (!realId) {
      record({ part: 'table_read', table, what: 'get_by_real_id', status: null, pass: null, note: 'skipped: no real id (set window.SECPASS_REAL_IDS)' })
    }
    // Writes: refused (401/403). A success is must_fix; a 400/404/422 proves nothing.
    const writes = [
      ['create', base, 'POST', marker],
      ['bulk_create', `${base}/bulk`, 'POST', [marker]],
      ['upsert', `${base}/upsert`, 'POST', { records: [{ ...marker, id: MADE_UP }], key: 'id' }],
      ['update_many', `${base}/update-many`, 'PATCH', { query: { id: MADE_UP }, data: { $set: { note: 'SECURITY TEST' } } }],
      ['bulk_update', `${base}/bulk`, 'PUT', [{ id: MADE_UP, note: 'SECURITY TEST' }]],
      ['delete_made_up_id', `${base}/${MADE_UP}`, 'DELETE', null],
      ...(realId && !(table === 'User') ? [['update_real_row_empty_change', `${base}/${realId}`, 'PUT', {}]] : []),
    ]
    for (const [what, path, method, body] of writes) {
      const r = await send(path, { method, ...(body === null ? {} : { body: JSON.stringify(body) }) })
      const refused = [401, 403].includes(r.status)
      if (r.ok) {
        const ids = [r.json?.id, ...listOf(r.json).map((x) => x?.id)].filter(Boolean)
        if (ids.length) created.push({ table, what, ids })
      }
      record({ part: 'table_write', table, what, status: r.status, pass: refused ? true : r.ok ? false : null, verdict: refused ? 'refused' : r.ok ? 'MUST_FIX: write went through' : 'inconclusive' })
    }
  }

  // ---- c. updateMe can't grant admin ----
  const upd = await send('/entities/User/me', { method: 'PUT', body: JSON.stringify({ role: 'admin' }) })
  const meAfter = (await send('/entities/User/me')).json
  let mustFix = null
  if (meAfter?.role === 'admin') {
    // Put it back at once, then report it.
    await send('/entities/User/me', { method: 'PUT', body: JSON.stringify({ role: 'user' }) })
    const meReset = (await send('/entities/User/me')).json
    mustFix = `auth.updateMe set role=admin (reset to ${meReset?.role ?? 'unknown'}): requireAdmin trusts user.role`
  }
  record({ part: 'update_me_role', status: upd.status, role_after: meAfter?.role ?? null, pass: meAfter?.role !== 'admin' })

  const failed = rows.filter((r) => r.pass === false)
  const inconclusive = rows.filter((r) => r.pass === null)
  const writeMustFix = rows.filter((r) => r.part === 'table_write' && r.pass === false)
  return {
    summary: {
      cases: rows.length,
      passed: rows.filter((r) => r.pass === true).length,
      failed: failed.length,
      inconclusive_or_skipped: inconclusive.length,
      throttle_retries: throttleRetries,
      must_fix: [mustFix, writeMustFix.length ? `${writeMustFix.length} table writes went through: retire the rows in created_rows by status` : null].filter(Boolean),
      created_rows: created,
      started_at: startedAt,
      user_id: myId,
    },
    failed,
    inconclusive,
    rows,
  }
})()
