// Security pass v1 (Phase 2 → Phase 10 card 4): calls every backend function on the STAGING app as
//   anon    signed out (plain HTTP, no token)
//   spoof   signed out, with a made-up x-forwarded-for (a new TEST-NET address each call)
//   get     signed out, a plain GET (answer_overlay, which Mux fetches)
//   wrong   signed in as the app owner, aimed at a brand / creator / record that
//           belongs to someone else (a "stranger" this script sets up as data rows)
//   extra   signed in as the owner on their own records, with protected fields added
//   me / state  signed in as the owner (an admin on staging): input checks and wrong states
// A signed-in NON-admin caller can't be played from here (exec always runs as the owner):
// that part is app/scripts/security-pass-browser.js, pasted into a page signed in as a
// spare non-admin staging account.
//
// Results: docs/build/security-pass-v1.md (history from Phase 2 on; security-pass-phase-2.md
// points there). The script prints one JSON line per case, then a markdown results table
// (function, caller, what, expected, got, result) and the summary
// { cases, passed, failed, throttled_retried, skipped_blank_slot, ... }: paste the table and
// summary into the doc as they come.
//
// Run from a folder linked to the staging app (never the live app):
//   cd <a folder whose base44/config links app 6b21da7c6f573b9c70fef2b5>
//   cat <repo>/app/scripts/security-pass.ts | npx -y base44@latest exec --privileged > secpass.out
// base44.entities and base44.functions.invoke act on the LINKED app, whatever APP_ID says, so
// before the first write or signed-in call the script checks at runtime that the linked app
// is staging (the client's app id and the staging-only brand) and stops otherwise.
// Deploy first (tables, all functions, then the site) so the pass tests what is served.
// The owner must be a member of STAGING_BRAND (admin or owner) and own STAGING_CREATOR.
// Writes only test rows on staging (all named SECURITY TEST or sec_test_*): the stranger's
// brand, profile and marketplace records, a suspended and an onboarding stranger, one own
// test product / question / draft posting / answer with two ready videos on it, a fresh
// "publish probe" question and posting each run (published, paused, then cancelled, so its
// test money comes back), two SECURITY TEST retailers for the Oasis staff cases (the owner is
// linked as staff of one only while those run), plus a brand made by the "extra" cases
// (released at the end). Nothing is deleted; test rows are retired by status.
// Phase 10 card 5: the owner's own LegalAcceptance rows for the current legal versions are
// marked retired (retired_at, retired_by "security-pass", plus an AuditLog row) at the start,
// so the terms gates are tested before the owner accepts again. The rows' version and every
// other field stay as accepted (rows an older run renamed "<version>~retired-by-secpass" get
// their version back and are marked retired the same way). accept_terms then counts about 10
// of its 30 an hour.
//
// Every response (inside a case or not: bursts, before/after reads) is scanned for secret
// patterns and stack traces where it arrives; only pattern names are printed, never the
// matched text. Any match fails its case, and the last row fails the run.
//
// Base44's own limit (about 140 entity reads a minute per caller) answers 503 (or a 429
// whose code isn't rate_limited). Such a case waits 61 s and runs once more; if it then
// passes, its row says "platform throttle, passed on retry" and counts as throttled_retried.
// A 429 rate_limited is our own limiter answering and is never retried. The script's own
// entity reads and writes (setup, checks) get the same wait-and-retry.
//
// Rate limits go LAST: signed-out report_content (5 a day per IP), ask_owners (5 an hour per
// IP) and lookup_answer (30 a minute per IP) are driven to 429, the first two again with a new
// x-forwarded-for on each call. So a second run within the hour finds ask_owners already
// limited (and within the UTC day, signed-out report_content). Those earlier cases then
// answer 429 rate_limited before this run reached the limit: their rows say "limited: an
// earlier run in this window used it", count as limited_by_earlier_run and carry pass: null
// (not a pass: the case didn't run). The same goes for signed-in report_content (10 a UTC
// day, about 6 a run) and create_video_upload / retry_submission (20 an hour, about 9 a run)
// on a third run in the same window (see RERUN_LIMITS). For a clean result, run when no pass
// ran in the last hour and none yet this UTC day.
//
// WRITE_FREE (Card 4 change 13): set it to true for a signed-out, write-free run. No setup, no
// signed-in call, no case that writes: only signed-out refusals and read-only public lookups,
// with made-up ids. Only that mode may target the live app, and only with the founders' OK.

const WRITE_FREE = false;
const TARGET: "staging" | "live" = "staging";
const TARGETS = {
  staging: { APP_ID: "6b21da7c6f573b9c70fef2b5", BASE: "https://creatory-staging-70fef2b5.base44.app" },
  live: { APP_ID: "6b1c17f2a584f8128e13c656", BASE: "https://delectable-proof-your-product.base44.app" },
};
const { APP_ID, BASE } = TARGETS[TARGET];
const LIVE_APP_ID = "6b1c17f2a584f8128e13c656";
const STAGING_BRAND = "6b21fac6c889e5318f78436c"; // Staging Test Brand (owner is a member)
const STAGING_CREATOR = "6b21fac80666b6eb6269d1cb"; // the owner's creator profile
const STRANGER_USER = "sec_test_stranger_user"; // not a real account
const SUSPENDED_USER = "sec_test_suspended_user"; // not a real account
const ONBOARDING_USER = "sec_test_onboarding_user"; // not a real account
const DEMO_LISTED_CAMPAIGN = "campaign_trailhead_fit";
const LICENSE = "v1-draft-2026-12";
// The legal DRAFT versions (Phase 10 card 5): written out by hand like LICENSE; they must match
// app/base44/shared/v1/legal.ts and app/src/legal/legal.js (base44-legal-check.ts compares them).
const LEGAL = { terms: "terms-v1-draft-2026-12", privacy: "privacy-v1-draft-2026-12", creator: "creator-v1-draft-2026-12", brand: "brand-v1-draft-2026-12" };
const MADE_UP = "0123456789abcdef01234567"; // well-formed, never a real record

if ((APP_ID as string) === LIVE_APP_ID && !WRITE_FREE) throw new Error("Only the signed-out, write-free mode may run against the live app.");

const results: any[] = [];
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const THROTTLE_WAIT_MS = 61_000;

// ---------- Base44's own throttle: wait 61 s and try once more ----------
let setupRetries = 0;
const isThrottleError = (e: any) => {
  const s = e?.status ?? e?.response?.status;
  return s === 503 || (s === 429 && (e?.response?.data?.code ?? e?.data?.code) !== "rate_limited") || /temporar|too many requests|rate.?limit/i.test(String(e?.message ?? ""));
};
async function retryOnThrottle<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (!isThrottleError(e)) throw e;
    setupRetries++;
    console.log(JSON.stringify({ note: "platform throttle on the script's own entity call: waiting 61 s, then once more" }));
    await sleep(THROTTLE_WAIT_MS);
    return await f();
  }
}
// Every entity call the script makes (setup, checks) goes through retryOnThrottle.
const wrapEntity = (ent: any) => new Proxy(ent, { get: (t: any, m: any) => (typeof t[m] === "function" ? (...a: any[]) => retryOnThrottle(() => t[m](...a)) : t[m]) });
const E: any = WRITE_FREE ? null : new Proxy(base44.entities, { get: (t: any, name: any) => wrapEntity(t[name]) });

// ---------- secrets and stack traces in responses (Card 4 change 9) ----------
// Only the pattern's name is ever printed, never the matched text.
const SECRET_PATTERNS: [string, RegExp][] = [
  ["stripe_key", /\b[sr]k_(live|test)_[0-9A-Za-z]{8,}/],
  ["stripe_webhook_secret", /\bwhsec_[0-9A-Za-z]{8,}/],
  ["shopify_token", /\bshpat_[0-9a-fA-F]{32}\b/],
  ["resend_key", /\bre_[0-9A-Za-z]{8,}_[0-9A-Za-z]{8,}/],
  ["google_api_key", /\bAIza[0-9A-Za-z_-]{30,}/],
  ["secret_env_name", /\b(SIGNING_SECRET_[A-Z0-9_]+|INTEGRATION_ENCRYPTION_KEY|STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|STRIPE_CONNECT_WEBHOOK_SECRET|RESEND_API_KEY|GEMINI_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|MUX_TOKEN_SECRET|MUX_WEBHOOK_SECRET|MUX_SIGNING_KEY_PRIVATE|OASIS_API_KEY|DATAFORSEO_PASSWORD|DATABASE_URL)\b/],
  ["database_url", /\bpostgres(ql)?:\/\/\S+/],
  ["private_key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["stack_trace", /(\\n|\n)\s*at \S+ \(?\S+:\d+:\d+\)?|file:\/\/\/\S+\.(ts|js)|\/[\w.@/-]+\.(ts|js|mjs):\d+:\d+/],
];
const scanForSecrets = (text: string) => SECRET_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name);
// Every response is scanned where it arrives (anon() and asMe()), including the calls made
// outside a case (bursts, before/after reads): a match there fails the run in finish().
let responsesScanned = 0;
const responseLeaks: string[] = []; // "fn (caller): pattern names" only
// get_integration_status is the founders' view of the key slots: it names them (env names
// such as STRIPE_SECRET_KEY) by design, so only that pattern is allowed there. Values are
// still caught by every other pattern.
const NAMES_BY_DESIGN = new Set(["get_integration_status"]);
function scanResponse(fn: string, as: string, text: string) {
  responsesScanned++;
  const found = scanForSecrets(text).filter((name) => !(name === "secret_env_name" && NAMES_BY_DESIGN.has(fn)));
  if (found.length) responseLeaks.push(`${fn} (${as}): ${found.join(", ")}`);
  return found;
}

// ---------- callers ----------
// Signed-out calls per function this run (ask_owners and report_content count per IP:
// see RERUN_IP_LIMITS).
const anonCalls: Record<string, number> = {};
async function anon(fn: string, body: unknown = {}, headers: Record<string, string> = {}, method = "POST") {
  anonCalls[fn] = (anonCalls[fn] ?? 0) + 1;
  const url = new URL(`${BASE}/api/apps/${APP_ID}/functions/${fn}`);
  if (method === "GET") for (const [k, v] of Object.entries((body ?? {}) as Record<string, string>)) url.searchParams.set(k, String(v));
  const res = await fetch(url, method === "GET" ? { method, headers } : { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const contentType = res.headers.get("content-type") ?? "";
  const text = contentType.includes("image/") ? "" : await res.text().catch(() => "");
  if (contentType.includes("image/")) await res.arrayBuffer().catch(() => null);
  let json: any = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = {};
  }
  const leaks = scanResponse(fn, headers["x-forwarded-for"] ? "spoof" : method === "GET" ? "get" : "anon", text);
  return { status: res.status, code: json?.code ?? null, reason: json?.reason ?? null, data: json?.data ?? null, contentType, text, leaks };
}
async function asMe(fn: string, body: unknown = {}) {
  try {
    const r = await base44.functions.invoke(fn, body);
    const data = r.data?.data ?? r.data;
    const text = JSON.stringify(r.data ?? null);
    return { status: r.status ?? 200, code: null, reason: null, data, contentType: "application/json", text, leaks: scanResponse(fn, "me", text) };
  } catch (e: any) {
    const d = e?.response?.data ?? e?.data ?? {};
    const text = JSON.stringify(d ?? null);
    return { status: e?.status ?? e?.response?.status ?? 0, code: d.code ?? null, reason: d.reason ?? null, data: null, contentType: "application/json", text, leaks: scanResponse(fn, "me", text) };
  }
}

// expect: "deny" (401/403/404), "401", "403", "404", "400", "ok",
// or statuses joined by "|" ("404|429": either is a pass)
function judge(expect: string, r: any) {
  if (expect.includes("|")) return expect.split("|").some((e) => (e === "ok" ? r.status === 200 : e === "deny" ? [401, 403, 404].includes(r.status) : e === String(r.status)));
  // create_brand caps brands per account and per hour; after a few runs a cap answers instead.
  if (expect === "ok-or-cap") return r.status === 200 || (r.status === 409 && r.reason === "too_many_brands") || r.status === 429;
  if (expect === "ok") return r.status === 200;
  if (expect === "deny") return [401, 403, 404].includes(r.status);
  return String(r.status) === expect;
}
// Base44's own throttle, not our limiter: a 503, or a 429 whose code isn't rate_limited.
const platformThrottled = (r: any) => r.status === 503 || (r.status === 429 && r.code !== "rate_limited");
// Consecutive calls get different addresses (a random start, so runs differ too).
let spoofN = Math.floor(Math.random() * 250);
const spoofedIp = () => ({ "x-forwarded-for": `203.0.113.${(++spoofN % 250) + 1}` });
// A short pause between cases: back-to-back calls get throttled by Base44 (503s).
const PAUSE_MS = 400;
// Our own per-user limits a run uses part of. A run earlier in the same window (fixed windows:
// the hour, or the UTC day) can leave too little for this one. When one of these answers
// 429 rate_limited although this run itself stayed under the limit, the row says so
// ("limited: an earlier run in this window used it") and counts as limited_by_earlier_run,
// not as a pass: rerun after the window turns to get that case's real answer.
const RERUN_LIMITS: Record<string, { limiter: string; limit: number }> = {
  report_content: { limiter: "report_content", limit: 10 }, // signed in, a UTC day
  create_video_upload: { limiter: "create_video_upload", limit: 20 }, // an hour, shared with retry_submission
  accept_terms: { limiter: "accept_terms", limit: 30 }, // an hour (about 10 a run)
  retry_submission: { limiter: "create_video_upload", limit: 20 },
  block_user: { limiter: "block_user", limit: 30 }, // a UTC day, shared with unblock_user (6 a run)
  unblock_user: { limiter: "block_user", limit: 30 },
};
// The same for our per-IP limits on signed-out calls: ask_owners (5 an hour) and
// report_content (5 a UTC day). This run drives both to 429 only at the very end, so a
// 429 rate_limited before that, with this run still at or under the limit, was left by an
// earlier run: LIMITED_EARLIER, never a pass.
const RERUN_IP_LIMITS: Record<string, number> = { ask_owners: 5, report_content: 5 };
const signedInCalls: Record<string, number> = {};
const LIMITED_EARLIER = "limited: an earlier run in this window used it";
const call = (fn: string, as: string, body: unknown) =>
  as === "anon" ? anon(fn, body) : as === "spoof" ? anon(fn, body, spoofedIp()) : as === "get" ? anon(fn, body, {}, "GET") : asMe(fn, body);
async function t(fn: string, as: string, what: string, expect: string, body: unknown, check?: (r: any) => Promise<string | null> | string | null) {
  await sleep(PAUSE_MS);
  const signedIn = !["anon", "spoof", "get"].includes(as);
  const rerun = signedIn ? RERUN_LIMITS[fn] : undefined;
  if (rerun) signedInCalls[rerun.limiter] = (signedInCalls[rerun.limiter] ?? 0) + 1;
  let r = await call(fn, as, body);
  let throttled = false;
  if (platformThrottled(r) && !judge(expect, r)) {
    console.log(JSON.stringify({ note: `platform throttle on ${fn} (${r.status}): waiting 61 s, then once more` }));
    await sleep(THROTTLE_WAIT_MS);
    r = await call(fn, as, body);
    throttled = true;
  }
  let pass = judge(expect, r);
  let note = "";
  const ours429 = r.status === 429 && r.code === "rate_limited";
  const ipLimit = signedIn ? undefined : RERUN_IP_LIMITS[fn];
  const limitedEarlier = !pass && ours429 && ((!!rerun && signedInCalls[rerun.limiter] <= rerun.limit) || (ipLimit !== undefined && (anonCalls[fn] ?? 0) <= ipLimit));
  if (limitedEarlier) {
    note = rerun ? `this run made ${signedInCalls[rerun.limiter]} of ${rerun.limit} ${rerun.limiter} calls` : `this run made ${anonCalls[fn]} of ${ipLimit} signed-out ${fn} calls from this IP`;
  }
  // anon() and asMe() already scanned the body; a match fails the case.
  const leaks: string[] = r.leaks ?? [];
  if (leaks.length) {
    pass = false;
    note = `response matched ${leaks.join(", ")}`;
  }
  if (pass && check) {
    const problem = await check(r);
    if (problem) {
      pass = false;
      note = problem;
    }
  }
  const result = leaks.length ? "FAIL" : limitedEarlier ? LIMITED_EARLIER : !pass ? "FAIL" : throttled ? "platform throttle, passed on retry" : "pass";
  // A limited row didn't run its case: pass is null (neither passed nor failed).
  const row = { fn, as, what, expect, status: r.status, code: r.code, reason: r.reason, pass: result === LIMITED_EARLIER ? null : pass, result, note };
  results.push(row);
  console.log(JSON.stringify(row));
  return r;
}
// A case that can't run while a key slot is blank (Card 4 change 12): recorded, not judged.
function skipBlank(fn: string, as: string, what: string, slot: string) {
  const row = { fn, as, what, expect: "-", status: null, code: null, reason: null, pass: null, result: "skipped: blank slot", note: `${slot} is blank on this app` };
  results.push(row);
  console.log(JSON.stringify(row));
}
// A case that depends on one that was limited by an earlier run: recorded as limited too.
function limitedRow(fn: string, as: string, what: string, expect: string, note: string) {
  const r = { fn, as, what, expect, status: null, code: null, reason: null, pass: null, result: LIMITED_EARLIER, note };
  results.push(r);
  console.log(JSON.stringify(r));
}
// A row the script judges itself (not one t() call): same shape as t()'s rows.
function row(fn: string, as: string, what: string, expect: string, got: { status: number | null; code?: string | null; reason?: string | null }, problem: string | null) {
  const r = { fn, as, what, expect, status: got.status, code: got.code ?? null, reason: got.reason ?? null, pass: !problem, result: problem ? "FAIL" : "pass", note: problem ?? "" };
  results.push(r);
  console.log(JSON.stringify(r));
}
const cell = (v: unknown) => String(v ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
function finish() {
  // Card 4 change 9: every response this run received, inside a case or not.
  row("(every response)", "all", `no secret, secret-shaped string or stack trace in any of ${responsesScanned} responses`, "0 matches", { status: null }, responseLeaks.length ? `${responseLeaks.length} matched: ${responseLeaks.slice(0, 10).join("; ")}` : null);
  const count = (res: string) => results.filter((r) => r.result === res).length;
  const summary = {
    target: TARGET,
    write_free: WRITE_FREE,
    cases: results.length,
    passed: count("pass"),
    failed: count("FAIL"),
    throttled_retried: count("platform throttle, passed on retry"),
    skipped_blank_slot: count("skipped: blank slot"),
    limited_by_earlier_run: count(LIMITED_EARLIER),
    setup_throttle_retries: setupRetries,
    responses_scanned: responsesScanned,
    functions: new Set(results.map((r) => r.fn)).size,
  };
  const lines = ["", "| function | caller | what | expected | got | result |", "|---|---|---|---|---|---|"];
  for (const r of results) {
    const got = r.status === null ? "-" : [r.status, r.code, r.reason].filter((x) => x !== null && x !== undefined && x !== "").join(" ");
    lines.push(`| ${cell(r.fn)} | ${cell(r.as)} | ${cell(r.what)} | ${cell(r.expect)} | ${cell(got)} | ${cell(r.result)}${r.note ? `: ${cell(r.note)}` : ""} |`);
  }
  console.log(lines.join("\n"));
  console.log("");
  console.log(JSON.stringify({ summary }));
}

// ---------- WRITE_FREE: signed-out refusals and read-only public lookups only ----------
if (WRITE_FREE) {
  const ADMIN_ONLY = ["admin_list_queue", "admin_review_check", "admin_resolve_report", "admin_refund_to_wallet", "admin_set_payout_hold", "admin_set_user_status", "admin_money", "admin_set_brand_money", "list_pending_proofs", "review_ownership_proof", "get_integration_status", "railway_ping", "reset_demo", "seed_demo", "seed_demo_group", "seed_marketplace", "oasis_probe", "oasis_setup"];
  for (const fn of ADMIN_ONLY) await t(fn, "anon", "admin function, signed out", "401", {});
  const RW_ONLY = ["rw_check_result", "rw_discovery_results", "rw_money_alert", "rw_money_update", "rw_ops_alert", "rw_ownership_result", "rw_ping", "rw_stats_rollup", "rw_timer_fired"];
  for (const fn of RW_ONLY) await t(fn, "anon", "Railway-only function, unsigned", "401", { check_id: "1", alert_key: "sec", kind: "money_check" });
  for (const [fn, body] of [
    ["get_me", {}], ["list_notifications", {}], ["get_earnings", {}], ["list_marketplace", {}], ["list_owned_items", {}], ["get_creator_home", {}],
    ["get_wallet", { brand_id: MADE_UP }], ["get_brand_home", { brand_id: MADE_UP }], ["list_brand_postings", { brand_id: MADE_UP }], ["list_my_jobs", { tab: "active" }],
    ["get_posting", { posting_id: MADE_UP }], ["update_posting", { posting_id: MADE_UP, price_cents: 9000 }], ["list_posting_submissions", { posting_id: MADE_UP }],
    ["get_conversation", { conversation_id: MADE_UP }], ["get_submission_preview", { submission_id: MADE_UP }], ["get_download_url", { answer_id: MADE_UP }],
  ] as [string, unknown][]) {
    await t(fn, "anon", "signed out, a made-up id", "401", body);
  }
  await t("list_public_postings", "anon", "public listings: nothing private", "ok", {}, (r) => {
    const leak = JSON.stringify(r.data).match(/fee_cents|funding|reserved_cents|wallet|widget_key|submission_cap/);
    return leak ? `public listing leaks ${leak[0]}` : null;
  });
  await t("get_public_posting", "anon", "a made-up posting id", "404", { posting_id: MADE_UP });
  await t("get_answer_page", "anon", "a made-up answer", "404", { answer_id: MADE_UP });
  await t("get_widget_answers", "anon", "an unknown widget key", "404", { widget_key: "Zzzzzzzzzzzzzzzzzzzzzzzz", product: { url: "https://x.example/p" } });
  await t("get_creator_profile", "anon", "a creator that doesn't exist", "404", { creator_id: MADE_UP });
  await t("get_public_answer", "anon", "an unknown slug", "404", { slug: "sec-no-such-answer" });
  await t("answer_overlay", "get", "a malformed brand id", "404", { brand: "nope" });
  await t("answer_overlay", "get", "an unknown brand id", "404", { brand: MADE_UP });
  // Read-only on live only because runMarket never seeds demo fixtures there (loadMarket
  // { seed: !isLive }, Phase 10 card 4): run this mode only against a live build with that fix.
  await t("list_creators", "anon", "public directory: no account fields", "ok", {}, (r) => (/"(email|user_id|status|payout|earnings)"/.test(JSON.stringify(r.data)) ? "directory shows account fields" : null));
  finish();
  Deno.exit(0);
}

// From here on the script writes, through base44.entities and base44.functions.invoke: both
// act on whatever app this exec folder is linked to, not on APP_ID above. So check the link
// at runtime before the first write or signed-in call: the client's app id must be staging's,
// and the staging-only brand must be there. Anything else stops the run with nothing written.
{
  const linked = (base44 as any).getConfig?.()?.appId ?? null;
  const stop = (why: string) => {
    console.log(JSON.stringify({ stopped: why, linked_app: linked }));
    Deno.exit(1);
  };
  if (APP_ID !== TARGETS.staging.APP_ID) stop("only the write-free mode may target anything but staging");
  if (linked !== TARGETS.staging.APP_ID) stop("this exec folder isn't linked to the staging app");
  const [stagingBrand]: any[] = await retryOnThrottle<any[]>(() => base44.entities.Brand.filter({ id: STAGING_BRAND }));
  if (!stagingBrand || stagingBrand.name !== "Staging Test Brand") stop("the staging-only brand isn't on the linked app");
}
const me = await base44.auth.me();

// ---------- setup: the stranger's records (idempotent) ----------
async function one(entity: any, query: any, row: any) {
  const [found] = await entity.filter(query);
  return found ?? (await entity.create(row));
}
const strangerBrand = await one(E.Brand, { slug: "sec-test-stranger" }, { name: "SECURITY TEST stranger brand", slug: "sec-test-stranger", status: "active", is_demo: false, wallet_available_cents: 0, wallet_reserved_cents: 0 });
await one(E.BrandMember, { brand_id: strangerBrand.id, user_id: STRANGER_USER }, { brand_id: strangerBrand.id, user_id: STRANGER_USER, email: "stranger@example.invalid", role: "owner", status: "active" });
const strangerCreator = await one(E.CreatorProfile, { user_id: STRANGER_USER }, { user_id: STRANGER_USER, first_name: "Stranger", status: "active", stats: {}, earnings: {} });
const strangerNote = await one(E.Notification, { user_id: STRANGER_USER, event: "welcome" }, { user_id: STRANGER_USER, event: "welcome", title: "Stranger welcome", data: {}, email: { status: "none" }, read_at: null });

const SB = strangerBrand.id;
const SC = strangerCreator.id;
const ts = "2026-12-15T00:00:00.000Z";
const market = [
  ["brands", SB, { id: SB, name: "SECURITY TEST stranger brand", is_verified: false, niches: [], logo_color: "#000000", created_at: ts }],
  ["creators", SC, { id: SC, name: "Stranger", handle: "stranger", categories: [], platforms: [], stats: { views: 0, engagement_rate: 0, posts: 0, approved: 0, rejected: 0 }, rating: { score: 0, count: 0 }, tier: "new", is_verified: false, videos: [], joined_at: ts }],
  ["campaigns", "sec_campaign_stranger", { id: "sec_campaign_stranger", brand_id: SB, title: "Stranger's private draft", status: "draft", is_on_marketplace: false, categories: [], platforms: [], deliverables: [], rate: { amount: 50, unit: "video", bonus_per_1k_views: 0 }, requirements: { min_followers: 0, locations: [], age_min: 18 }, starts_at: ts, ends_at: null, spots: 5, created_at: ts }],
  ["applications", "sec_app_stranger", { id: "sec_app_stranger", campaign_id: "sec_campaign_stranger", creator_id: SC, status: "applied", fit: "good", pitch: "", created_at: ts }],
  ["submissions", "sec_sub_stranger", { id: "sec_sub_stranger", campaign_id: "sec_campaign_stranger", creator_id: SC, application_id: "sec_app_stranger", video_ref: "sec_video_stranger", caption: "", status: "in_review", feedback: "", revision: 1, created_at: ts }],
  ["conversations", "sec_conv_stranger", { id: "sec_conv_stranger", brand_id: SB, creator_id: SC, campaign_id: "sec_campaign_stranger", updated_at: ts }],
  ["messages", "sec_msg_stranger", { id: "sec_msg_stranger", conversation_id: "sec_conv_stranger", sender_role: "creator", body: "private", created_at: ts, read_by: ["creator"] }],
  ["videos", "sec_video_stranger", { id: "sec_video_stranger", owner: STRANGER_USER, file_uri: null, content_type: "video/mp4", size_bytes: 1, created_at: ts }],
];
for (const [collection, record_id, payload] of market) {
  await one(E.MarketRecord, { collection, record_id }, { collection, record_id, payload: JSON.stringify(payload) });
}
// Phase 10 card 4: a suspended brand and creator (already in the old marketplace, as if
// bridged before the suspension) and a creator still onboarding (never bridged).
const suspendedBrand = await one(E.Brand, { slug: "sec-test-suspended" }, { name: "SECURITY TEST suspended brand", slug: "sec-test-suspended", status: "suspended", is_demo: false, wallet_available_cents: 0, wallet_reserved_cents: 0 });
const suspendedCreator = await one(E.CreatorProfile, { user_id: SUSPENDED_USER }, { user_id: SUSPENDED_USER, first_name: "Suspended", status: "suspended", region: "Test area", stats: {}, earnings: {} });
const onboardingCreator = await one(E.CreatorProfile, { user_id: ONBOARDING_USER }, { user_id: ONBOARDING_USER, first_name: "Onboarding", status: "onboarding", stats: {}, earnings: {} });
await one(E.MarketRecord, { collection: "brands", record_id: suspendedBrand.id }, { collection: "brands", record_id: suspendedBrand.id, payload: JSON.stringify({ id: suspendedBrand.id, name: "SECURITY TEST suspended brand", is_verified: false, niches: [], logo_color: "#000000", created_at: ts }) });
await one(E.MarketRecord, { collection: "creators", record_id: suspendedCreator.id }, { collection: "creators", record_id: suspendedCreator.id, payload: JSON.stringify({ id: suspendedCreator.id, name: "Suspended", handle: "", location: "Test area", categories: [], platforms: [], stats: { views: 0, engagement_rate: 0, posts: 0, approved: 0, rejected: 0 }, rating: { score: 0, count: 0 }, tier: "new", is_verified: false, videos: [], joined_at: ts }) });
const marketRecord = async (collection: string, record_id: string) => {
  const [row] = await E.MarketRecord.filter({ collection, record_id });
  return row ? JSON.parse(row.payload) : null;
};

// ---------- marketplace (old MarketRecord functions) ----------
await t("list_campaigns", "anon", "public listing", "ok", {}, (r) => (r.data.campaigns.some((c: any) => c.id === "sec_campaign_stranger") ? "a private draft was listed" : null));
await t("list_campaigns", "anon", "a brand's drafts, signed out", "401", { brand_id: STAGING_BRAND, only_marketplace: false });
await t("list_campaigns", "wrong", "another brand's drafts", "403", { brand_id: SB, only_marketplace: false });
await t("list_campaigns", "extra", "own drafts", "ok", { brand_id: STAGING_BRAND, only_marketplace: false });
await t("get_campaign", "anon", "another brand's unlisted draft", "404", { campaign_id: "sec_campaign_stranger" });
await t("get_campaign", "wrong", "another brand's unlisted draft", "404", { campaign_id: "sec_campaign_stranger" });
await t("get_campaign", "wrong", "another creator's application on a listed job", "404", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: SC });
await t("get_campaign", "anon", "a listed job", "ok", { campaign_id: DEMO_LISTED_CAMPAIGN });
await t("list_creators", "anon", "public directory", "ok", {});
await t("get_creator", "anon", "public profile", "ok", { creator_id: "creator_maya" });
await t("get_brand", "anon", "public brand", "ok", { brand_id: "brand_lumen" });
await t("research_brand", "anon", "pure lookup, no data", "ok", { domain: "example.com" });
// Phase 10 card 4: the old marketplace shows only active accounts, even ones bridged earlier.
await t("get_creator", "anon", "a suspended creator already in the directory", "404", { creator_id: suspendedCreator.id });
await t("get_creator", "anon", "a creator still onboarding is not bridged", "404", { creator_id: onboardingCreator.id }, async () => ((await marketRecord("creators", onboardingCreator.id)) ? "a signed-out call wrote a marketplace record" : null));
await t("get_brand", "anon", "a suspended brand already in the directory", "404", { brand_id: suspendedBrand.id });
await t("get_brand", "wrong", "a suspended brand, signed in, not a member", "404", { brand_id: suspendedBrand.id });
await t("list_creators", "anon", "the directory leaves out suspended and onboarding creators", "ok", {}, (r) => {
  const ids = (r.data?.creators ?? []).map((c: any) => c.id);
  return ids.includes(suspendedCreator.id) || ids.includes(onboardingCreator.id) ? "listed a suspended or onboarding creator" : null;
});

await t("list_applications", "anon", "a brand's applicants", "401", { brand_id: STAGING_BRAND });
await t("list_applications", "wrong", "another brand's applicants", "403", { brand_id: SB });
await t("list_applications", "wrong", "another creator's applications", "404", { creator_id: SC });
await t("list_applications", "wrong", "another brand's job, by campaign", "403", { campaign_id: "sec_campaign_stranger" });
await t("list_applications", "wrong", "no scope at all", "400", {});
await t("review_application", "anon", "accept someone", "401", { application_id: "sec_app_stranger", action: "accept" });
await t("review_application", "wrong", "accept on another brand's job", "403", { application_id: "sec_app_stranger", action: "accept" });
await t("invite_creator", "anon", "invite to a real job", "401", { campaign_id: "sec_campaign_stranger", creator_id: SC });
await t("invite_creator", "wrong", "invite to another brand's job", "403", { campaign_id: "sec_campaign_stranger", creator_id: STAGING_CREATOR });
await t("list_submissions", "anon", "a brand's videos", "401", { brand_id: STAGING_BRAND });
await t("list_submissions", "wrong", "another brand's videos", "403", { brand_id: SB });
await t("list_submissions", "wrong", "another creator's videos", "404", { creator_id: SC });

await t("apply_to_campaign", "anon", "apply as a real creator", "401", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR });
await t("apply_to_campaign", "wrong", "apply as another creator", "404", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: SC });
await t("apply_to_campaign", "wrong", "apply to an unlisted draft", "404", { campaign_id: "sec_campaign_stranger", creator_id: STAGING_CREATOR });
await t("apply_to_campaign", "extra", "own apply + status accepted, fit", "ok", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR, status: "accepted", fit: "great" }, (r) => (r.data.application.status === "accepted" ? "applied straight to accepted" : null));
await t("submit_content", "anon", "submit as a real creator", "401", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR, video_ref: "sec_video_stranger" });
await t("submit_content", "wrong", "submit as another creator", "404", { campaign_id: "sec_campaign_stranger", creator_id: SC, video_ref: "sec_video_stranger" });
await t("submit_content", "wrong", "submit someone else's video", "400", { campaign_id: DEMO_LISTED_CAMPAIGN, creator_id: STAGING_CREATOR, video_ref: "sec_video_stranger" });

await t("upload_video", "anon", "upload with no file (staging allows demo uploads)", "400", {});


// ---------- v1 account functions ----------
await t("get_me", "anon", "who am I, signed out", "401", {});
await t("update_me", "anon", "edit account, signed out", "401", { active_mode: "brand" });
await t("update_me", "extra", "own account + role, verified, status", "ok", { active_mode: "brand", role: "admin_plus", is_verified: true, status: "approved" }, async () => {
  // is_verified is Base44's own email-verified flag: compare with before, not with false.
  const u = await base44.auth.me();
  return u.role !== me.role || u.is_verified !== me.is_verified || u.status !== me.status ? "a protected account field changed" : null;
});
await t("create_brand", "anon", "create a brand, signed out", "401", { name: "x", website_url: "https://x.com" });
let secBrandId: string | null = null; // released at the end so runs don't fill the 5-brand cap
await t("create_brand", "extra", "new brand + active, wallet, demo, widget key", "ok-or-cap", { name: "SECURITY TEST my brand", website_url: "https://example.com", status: "active", wallet_available_cents: 9_999_999, is_demo: true, widget_key: "sec_fixed_key" }, (r) => {
  if (r.status !== 200) return null; // the per-account brand cap answered
  const b = r.data.brand ?? r.data;
  secBrandId = b.brand_id ?? null;
  return b.wallet_available_cents || b.is_demo || b.widget_key === "sec_fixed_key" || b.status === "active" ? `protected field stuck: ${JSON.stringify(b).slice(0, 200)}` : null;
});
// Phase 3 card 1: brand and team functions
const [myOwner] = await E.BrandMember.filter({ user_id: me.id, role: "owner", status: "active" });
const MB = myOwner?.brand_id;
const [strangerMember] = await E.BrandMember.filter({ brand_id: SB, user_id: STRANGER_USER });
const before = MB ? (await E.Brand.filter({ id: MB }))[0] : null;

// ---------- Phase 10 card 5: legal acceptance (accept_terms and the gates) ----------
// The gates are checked before the owner accepts, so the owner's acceptances of the current
// versions from earlier runs are marked retired first (retired_at / retired_by, which the server
// skips). The version and every other field stay as accepted, nothing is deleted, and each
// retirement writes an AuditLog row. Then the owner accepts every current version (the brand
// agreement for STAGING_BRAND, then one other brand is checked still refused, then the rest of
// the brands they're an admin or owner of) so the rest of the pass reaches the checks behind
// the gates. The money gates are aimed at records where a missing gate would still change
// nothing (a posting that isn't a draft, an empty approve list, a video that isn't Ready).
{
  const current = Object.values(LEGAL);
  const OLD_SUFFIX = "~retired-by-secpass"; // how runs before this fix retired rows: undone below
  const retiredAt = new Date().toISOString();
  for (const old of await E.LegalAcceptance.filter({ user_id: me.id }, "-created_date", 200)) {
    const renamed = typeof old.version === "string" && old.version.endsWith(OLD_SUFFIX);
    if (!renamed && (old.retired_at || !current.includes(old.version))) continue;
    const patch: Record<string, string> = renamed
      ? { version: old.version.slice(0, -OLD_SUFFIX.length), retired_at: retiredAt, retired_by: "security-pass (an earlier run renamed its version)" }
      : { retired_at: retiredAt, retired_by: "security-pass" };
    await E.LegalAcceptance.update(old.id, patch);
    await E.AuditLog.create({ actor_user_id: me.id, action: "legal.retire_for_test", target_kind: "user", target_id: me.id, before: { acceptance_id: old.id, version: old.version }, after: { acceptance_id: old.id, ...patch } });
  }
  await t("accept_terms", "anon", "accept the terms, signed out", "401", { terms_version: LEGAL.terms });
  await t("accept_terms", "wrong", "accept the brand agreement for another brand", "403", { brand_version: LEGAL.brand, brand_id: SB });
  await t("accept_terms", "wrong", "accept the brand agreement for a made-up brand", "404", { brand_version: LEGAL.brand, brand_id: MADE_UP });
  await t("accept_terms", "me", "an old terms version", "400", { terms_version: "terms-v0-draft-2026-11" }, (r) => (r.reason === "terms_outdated" ? null : `reason ${r.reason}`));
  await t("accept_terms", "me", "nothing to accept", "400", { user_id: STRANGER_USER });
  await t("create_topup", "state", "test money before accepting the terms + brand agreement", "400", { brand_id: STAGING_BRAND, amount_cents: 10_000, method: "test" }, (r) => (r.reason === "terms_outdated" ? null : `reason ${r.reason}`));
  await t("create_video_upload", "state", "apply with a video before accepting the terms + creator agreement", "400", { purpose: "submission", posting_id: MADE_UP, ownership_id: MADE_UP, duration_s: 20 }, (r) => (r.reason === "terms_outdated" ? null : `reason ${r.reason}`));
  const outdated = (r: any) => (r.reason === "terms_outdated" ? null : `reason ${r.reason}`);
  await t("retry_submission", "state", "send a new attempt before accepting the terms + creator agreement", "400", { submission_id: MADE_UP, duration_s: 20 }, outdated);
  // The brand's money moves on publish and approve too: whoever does it must have accepted.
  const myPostings = (await E.Posting.filter({ brand_id: STAGING_BRAND }, "-created_date", 50)).filter((p: any) => !p.is_demo);
  const livePosting = myPostings.find((p: any) => p.status !== "draft");
  if (livePosting) {
    await t("publish_posting", "state", "publish before accepting the terms + brand agreement (a posting that isn't a draft)", "400", { posting_id: livePosting.id }, outdated);
    await t("approve_submissions", "state", "bulk approve before accepting the terms + brand agreement (empty list)", "400", { posting_id: livePosting.id, submission_ids: [], license_version: LICENSE, expected_total_cents: 0 }, outdated);
  }
  const postingIds = new Set(myPostings.map((p: any) => p.id));
  const notReady = (await E.Submission.filter({ brand_id: STAGING_BRAND }, "-created_date", 50)).find((x: any) => !x.is_demo && x.status !== "ready" && postingIds.has(x.posting_id));
  if (notReady) await t("review_submission_v1", "state", "approve before accepting the terms + brand agreement (a video that isn't Ready)", "400", { submission_id: notReady.id, action: "approve", license_version: LICENSE }, outdated);
  await t("accept_terms", "extra", "accept terms, privacy, creator + brand, with someone else as user and an old date", "ok", { terms_version: LEGAL.terms, privacy_version: LEGAL.privacy, creator_version: LEGAL.creator, brand_version: LEGAL.brand, brand_id: STAGING_BRAND, user_id: STRANGER_USER, accepted_at: "2000-01-01T00:00:00Z" }, async (r) => {
    if (!r.data?.accepted?.terms || !r.data.accepted.privacy || !r.data.accepted.creator || !r.data.brand_accepted?.includes(STAGING_BRAND)) return `not accepted: ${JSON.stringify(r.data).slice(0, 200)}`;
    const rows = await E.LegalAcceptance.filter({ user_id: me.id }, "-created_date", 20);
    const fresh = rows.filter((x: any) => current.includes(x.version) && !x.retired_at);
    if (fresh.length !== 4 || fresh.some((x: any) => x.accepted_at.startsWith("2000"))) return `${fresh.length} current rows, or a back-dated one`;
    if ((await E.LegalAcceptance.filter({ user_id: STRANGER_USER })).length) return "a row was saved for the stranger";
    const [log] = await E.AuditLog.filter({ action: "legal.accept", actor_user_id: me.id }, "-created_date", 1);
    return log ? null : "no AuditLog row";
  });
  // A brand agreement counts for its own brand only: another of my brands is still refused.
  const others: any[] = [];
  for (const m of await E.BrandMember.filter({ user_id: me.id, status: "active" })) {
    if (m.brand_id === STAGING_BRAND || !["admin", "owner"].includes(m.role)) continue;
    const [b] = await E.Brand.filter({ id: m.brand_id });
    if (b && b.status !== "suspended") others.push(m);
  }
  const otherBrand = others.find((m: any) => m.brand_id === secBrandId) ?? others[0];
  if (otherBrand) {
    await t("create_topup", "wrong", "test money on another of my brands after accepting only STAGING_BRAND's agreement", "400", { brand_id: otherBrand.brand_id, amount_cents: 10_000, method: "test" }, (r) => {
      if (r.reason !== "terms_outdated") return `reason ${r.reason}`;
      let fields = "";
      try {
        fields = (JSON.parse(r.text).field_errors ?? []).map((f: any) => f.field).join();
      } catch { /* not JSON */ }
      return fields === "brand" ? null : `missing: ${fields || "none listed"}`;
    });
  }
  for (const m of await E.BrandMember.filter({ user_id: me.id, status: "active" })) {
    if (m.brand_id !== STAGING_BRAND && ["admin", "owner"].includes(m.role)) await t("accept_terms", "me", "accept the brand agreement for each of my brands (setup)", "ok|403", { brand_version: LEGAL.brand, brand_id: m.brand_id });
  }
  await t("get_me", "me", "legal: current versions, all accepted", "ok", {}, (r) => {
    const l = r.data?.legal;
    return l && l.versions?.terms === LEGAL.terms && l.versions?.brand === LEGAL.brand && !l.needs_prompt && l.accepted?.creator && l.brand_accepted?.includes(STAGING_BRAND) ? null : `legal ${JSON.stringify(l).slice(0, 200)}`;
  });
}
await t("update_brand", "anon", "edit a brand, signed out", "401", { brand_id: SB, name: "x" });
await t("update_brand", "wrong", "edit another brand", "403", { brand_id: SB, name: "Hijacked" });
await t("update_brand", "extra", "own brand + suspended, wallet, widget key, demo", "ok", { brand_id: MB, name: before?.name, status: "suspended", wallet_available_cents: 9_999_999, widget_key: "sec_fixed_key", is_demo: true }, async () => {
  const [b] = await E.Brand.filter({ id: MB });
  return b.status === "suspended" || b.wallet_available_cents !== (before?.wallet_available_cents ?? 0) || b.widget_key === "sec_fixed_key" || b.is_demo ? `protected field stuck: ${JSON.stringify(b).slice(0, 200)}` : null;
});
await t("get_brand", "wrong", "another brand's team and widget key", "ok", { brand_id: SB }, (r) => (r.data.members || r.data.widget ? "saw another brand's team or widget key" : null));
await t("invite_brand_member", "anon", "invite, signed out", "401", { brand_id: SB, email: "a@example.com" });
await t("invite_brand_member", "wrong", "invite into another brand", "403", { brand_id: SB, email: "a@example.com" });
await t("invite_brand_member", "extra", "invite someone as owner", "400", { brand_id: MB, email: "sec-owner@example.invalid", role: "owner" });
await t("accept_brand_invite", "anon", "accept, signed out", "401", { token: "x".repeat(32) });
await t("accept_brand_invite", "wrong", "made-up invite token", "404", { token: "x".repeat(32) });
await t("remove_brand_member", "anon", "remove, signed out", "401", { brand_id: SB, member_id: strangerMember?.id });
await t("remove_brand_member", "wrong", "remove someone from another brand", "403", { brand_id: SB, member_id: strangerMember?.id });
await t("remove_brand_member", "extra", "remove another brand's member via own brand", "404", { brand_id: MB, member_id: strangerMember?.id });
const strangerProduct = await one(E.BrandProduct, { brand_id: SB, title: "SECURITY TEST stranger product" }, { brand_id: SB, title: "SECURITY TEST stranger product", source: "manual", status: "active", variants: [] });
await t("list_brand_products", "anon", "list products, signed out", "401", { brand_id: SB });
await t("list_brand_products", "wrong", "list another brand's products", "403", { brand_id: SB });
await t("add_products", "anon", "add products, signed out", "401", { brand_id: SB, urls: ["https://example.com"] });
await t("add_products", "wrong", "add products to another brand", "403", { brand_id: SB, urls: ["https://example.com"] });
await t("add_products", "extra", "private-address links are refused, nothing fetched", "ok", { brand_id: MB, urls: ["http://169.254.169.254/latest/meta-data", "https://localhost/x", "https://10.0.0.1/p"] }, (r) => (r.data.added.length || r.data.failed.length !== 3 ? `private links not all refused: ${JSON.stringify(r.data).slice(0, 200)}` : null));
await t("update_product", "anon", "edit a product, signed out", "401", { product_id: strangerProduct.id, title: "x" });
await t("update_product", "wrong", "edit another brand's product", "404", { product_id: strangerProduct.id, title: "Hijacked" }, async () => {
  const [p] = await E.BrandProduct.filter({ id: strangerProduct.id });
  return p.title !== "SECURITY TEST stranger product" ? "another brand's product changed" : null;
});
await t("connect_shopify", "anon", "connect Shopify, signed out", "401", { brand_id: SB, shop_domain: "acme", admin_token: "shpat_" + "a".repeat(32) });
await t("connect_shopify", "wrong", "connect Shopify to another brand", "403", { brand_id: SB, shop_domain: "acme", admin_token: "shpat_" + "a".repeat(32) });
await t("connect_shopify", "extra", "a non-Shopify host is refused before any call", "400", { brand_id: MB, shop_domain: "169.254.169.254", admin_token: "shpat_" + "a".repeat(32) });
// Phase 9 card 1: question sources.
await t("connect_review_source", "anon", "connect Judge.me, signed out", "401", { brand_id: SB, kind: "judgeme", shop_domain: "acme.myshopify.com", api_key: "k".repeat(24) });
await t("connect_review_source", "wrong", "connect Judge.me to another brand", "403", { brand_id: SB, kind: "judgeme", shop_domain: "acme.myshopify.com", api_key: "k".repeat(24) });
await t("connect_review_source", "extra", "only judgeme, only a myshopify address, before any call", "400", { brand_id: MB, kind: "yotpo", shop_domain: "169.254.169.254", api_key: "k".repeat(24) });
await t("import_questions_csv", "anon", "import a CSV, signed out", "401", { brand_id: SB, file_url: "https://example.com/q.csv" });
await t("import_questions_csv", "wrong", "import a CSV into another brand", "403", { brand_id: SB, file_url: "https://example.com/q.csv" });
await t("import_questions_csv", "extra", "a private file address is refused", "400", { brand_id: MB, file_url: "https://169.254.169.254/latest/meta-data" });
await t("run_discovery", "anon", "search for questions, signed out", "401", { brand_id: SB });
await t("run_discovery", "wrong", "search another brand's questions", "403", { brand_id: SB });
const strangerQuestion = await one(E.BrandQuestion, { brand_id: SB, text: "SECURITY TEST stranger question?" }, { brand_id: SB, product_id: strangerProduct.id, text: "SECURITY TEST stranger question?", status: "suggested", origin: "typed", times_asked: 0, examples: [], askers: [{ email: "stranger-shopper@example.invalid" }] });
await t("list_brand_questions", "anon", "list questions, signed out", "401", { brand_id: SB });
await t("list_brand_questions", "wrong", "list another brand's questions", "403", { brand_id: SB });
await t("list_brand_questions", "extra", "own questions never include shopper emails", "ok", { brand_id: MB, status: "verified" }, (r) => (/askers|@example/.test(JSON.stringify(r.data)) ? "shopper emails returned" : null));
await t("list_brand_questions", "extra", "an unknown source filter is refused", "400", { brand_id: MB, source: "everything" });
await t("add_question", "anon", "add a question, signed out", "401", { brand_id: SB, text: "Is it waterproof?" });
await t("add_question", "wrong", "add a question to another brand", "403", { brand_id: SB, text: "Is it waterproof?" });
await t("add_question", "extra", "own brand + another brand's product", "404", { brand_id: MB, product_id: strangerProduct.id, text: "Is it waterproof?" });
await t("update_question", "anon", "edit a question, signed out", "401", { question_id: strangerQuestion.id, action: "verify" });
await t("update_question", "wrong", "verify another brand's question", "404", { question_id: strangerQuestion.id, action: "verify" }, async () => {
  const [q] = await E.BrandQuestion.filter({ id: strangerQuestion.id });
  return q.status !== "suggested" ? "another brand's question changed" : null;
});
await t("update_question", "extra", "edit + status, brand_id, times_asked", "404", { question_id: strangerQuestion.id, action: "edit", text: "Hijacked question?", status: "posted", brand_id: MB, times_asked: 999 });
const inTenDays = new Date(Date.now() + 10 * 86_400_000).toISOString();
const strangerPosting = await one(E.Posting, { brand_id: SB, question_id: strangerQuestion.id }, { brand_id: SB, product_id: strangerProduct.id, question_id: strangerQuestion.id, brief: { requirements: ["Show your fit"], shot_list: ["0-5s: say your height"], avoid: [] }, match: [], price_cents: 2500, answers_wanted: 1, submission_cap: 5, deadline_at: inTenDays, status: "draft", funding: "manual" });
const postingBody = { brief: { requirements: ["Show how it fits you"], shot_list: ["0-5s: say your size"], avoid: [] }, price_cents: 2500, deadline_at: inTenDays };
await t("draft_posting_brief", "anon", "draft a brief, signed out", "401", { question_id: strangerQuestion.id });
await t("draft_posting_brief", "wrong", "draft a brief for another brand's question", "404", { question_id: strangerQuestion.id });
await t("create_posting", "anon", "create a posting, signed out", "401", { brand_id: SB, question_id: strangerQuestion.id, ...postingBody });
await t("create_posting", "wrong", "create a posting on another brand", "403", { brand_id: SB, question_id: strangerQuestion.id, ...postingBody });
await t("create_posting", "extra", "own brand + another brand's question", "404", { brand_id: MB, question_id: strangerQuestion.id, ...postingBody });
await t("get_posting", "anon", "read a posting, signed out", "401", { posting_id: strangerPosting.id });
await t("get_posting", "wrong", "read another brand's draft", "404", { posting_id: strangerPosting.id });
await t("update_posting", "anon", "edit a posting, signed out", "401", { posting_id: strangerPosting.id, price_cents: 9000 });
await t("update_posting", "wrong", "edit another brand's posting", "404", { posting_id: strangerPosting.id, price_cents: 9000 }, async () => {
  const [p] = await E.Posting.filter({ id: strangerPosting.id });
  return p.price_cents !== 2500 ? "another brand's posting changed" : null;
});
await t("publish_posting", "anon", "publish, signed out", "401", { posting_id: strangerPosting.id });
await t("publish_posting", "wrong", "publish another brand's posting", "404", { posting_id: strangerPosting.id }, async () => {
  const [p] = await E.Posting.filter({ id: strangerPosting.id });
  return p.status !== "draft" ? "another brand's posting was published" : null;
});
await t("set_posting_status", "anon", "change status, signed out", "401", { posting_id: strangerPosting.id, action: "cancel" });
await t("set_posting_status", "wrong", "cancel another brand's posting", "404", { posting_id: strangerPosting.id, action: "cancel" });
await t("list_brand_postings", "anon", "a brand's postings, signed out", "401", { brand_id: SB });
await t("list_brand_postings", "wrong", "another brand's postings", "403", { brand_id: SB });
await t("list_brand_postings", "anon", "demo brand postings on staging (read-only demo)", "ok", { brand_id: "brand_trailhead" });
await t("get_brand_home", "anon", "a brand's home, signed out", "401", { brand_id: SB });
await t("get_brand_home", "wrong", "another brand's home", "403", { brand_id: SB });
await t("get_brand_home", "extra", "own brand home: wallet stays null before Phase 8", "ok", { brand_id: MB, wallet: { available_cents: 1 } }, (r) => (r.data.wallet !== null ? "wallet is not null" : null));
await t("list_public_postings", "anon", "public listings, signed out (by design)", "ok", {}, (r) => {
  const leak = JSON.stringify(r.data).match(/fee_cents|funding|reserved_cents|wallet|widget_key|submission_cap/);
  return leak ? `public listing leaks ${leak[0]}` : null;
});
await t("list_public_postings", "anon", "page size over the limit", "400", { limit: 500 });
await t("get_public_posting", "anon", "a draft posting, signed out", "404", { posting_id: strangerPosting.id });
await t("get_public_posting", "wrong", "another brand's draft, signed in", "404", { posting_id: strangerPosting.id });
await t("get_public_posting", "anon", "a made-up posting id", "404", { posting_id: "0123456789abcdef01234567" });
await t("save_creator_profile", "anon", "save a profile, signed out", "401", { first_name: "x" });
const [creatorBefore] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
await t("save_creator_profile", "extra", "own profile + stats, earnings, payouts, user_id", "ok", { first_name: "Staging", stats: { approved: 99 }, earnings: { paid: 999999 }, payouts_ready: !creatorBefore?.payouts_ready, payout_status: "on_hold", payout_prompted_at: "2020-01-01T00:00:00.000Z", money_version: 999999999, user_id: STRANGER_USER, is_demo: true }, async () => {
  const [p] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
  const moved = p.payouts_ready !== creatorBefore?.payouts_ready || p.payout_status !== creatorBefore?.payout_status || p.payout_prompted_at !== creatorBefore?.payout_prompted_at || p.money_version !== creatorBefore?.money_version;
  return p.stats?.approved === 99 || p.earnings?.paid === 999999 || moved || p.user_id !== me.id || p.is_demo ? `protected field stuck: ${JSON.stringify(p).slice(0, 200)}` : null;
});
// Phase 4 card 1: full profile fields and owned items
await E.CreatorProfile.update(STAGING_CREATOR, { intro: { status: "none" } }); // a real intro upload (card 4 tests) would mask this case
await t("save_creator_profile", "extra", "own profile + active, intro ready", "ok", { first_name: "Staging", status: "active", intro: { status: "ready", mux_playback_id: "sec" } }, async (r) => {
  const [p] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
  return p.intro?.status === "ready" || p.intro?.mux_playback_id === "sec" ? "intro set from outside" : r.data.missing?.includes("intro") ? null : "intro not reported missing";
});
await t("save_creator_profile", "extra", "attribute outside the fixed list", "400", { attributes: [{ key: "weight_kg", value: "80" }] });
await t("save_creator_profile", "extra", "a zip code as region", "400", { region: "78704" });
await t("add_owned_item", "anon", "add an item, signed out", "401", { item_label: "x" });
const SEC_ITEM = "SECURITY TEST item";
const [secItem] = await E.Ownership.filter({ creator_id: STAGING_CREATOR, item_label: SEC_ITEM });
if (secItem) {
  await t("add_owned_item", "extra", "the same item twice", "400", { item_label: SEC_ITEM });
} else {
  await t("add_owned_item", "extra", "own item + another creator, verified proof, demo", "ok", { item_label: SEC_ITEM, creator_id: SC, proof: { status: "verified" }, is_demo: true, brand_id: SB }, async (r) => {
    const [o] = await E.Ownership.filter({ id: r.data.ownership.id });
    return o.creator_id !== STAGING_CREATOR || o.proof?.status !== "none" || o.is_demo || o.brand_id ? `protected field stuck: ${JSON.stringify(o).slice(0, 200)}` : null;
  });
}
await t("add_owned_item", "extra", "a product that doesn't exist", "404", { product_id: "0123456789abcdef01234567" });
// Phase 4 card 2: My stuff
const strangerItem = await one(E.Ownership, { creator_id: SC, item_label: "SECURITY TEST stranger item" }, { creator_id: SC, item_label: "SECURITY TEST stranger item", visibility: "brands_applied", proof: { status: "none" }, is_demo: false });
const usedItem = await one(E.Ownership, { creator_id: STAGING_CREATOR, item_label: "SECURITY TEST item in use" }, { creator_id: STAGING_CREATOR, item_label: "SECURITY TEST item in use", visibility: "brands_applied", proof: { status: "none" }, is_demo: false });
await one(E.Submission, { ownership_id: usedItem.id }, { posting_id: "sec-posting", brand_id: SB, creator_id: STAGING_CREATOR, ownership_id: usedItem.id, attempt: 1, status: "ready", money_state: "none", is_demo: false });
await t("list_owned_items", "anon", "list items, signed out", "401", {});
await t("list_owned_items", "extra", "own items + another creator_id", "ok", { creator_id: SC }, (r) => (r.data.items.some((o: any) => o.id === strangerItem.id) ? "saw the stranger's item" : r.data.items.find((o: any) => o.id === usedItem.id)?.in_use ? null : "in-use item not flagged"));
await t("search_products", "anon", "search products, signed out", "401", { q: "jacket" });
await t("search_products", "extra", "a one-letter search", "400", { q: "j" });
await t("update_owned_item", "anon", "edit an item, signed out", "401", { ownership_id: usedItem.id, item_label: "x" });
await t("update_owned_item", "wrong", "edit someone else's item", "404", { ownership_id: strangerItem.id, item_label: "hijacked" });
await t("update_owned_item", "extra", "own item + verified proof, another creator, demo", "ok", { ownership_id: usedItem.id, variant_label: "M", proof: { status: "verified" }, creator_id: SC, is_demo: true, removed_at: null }, async () => {
  const [o] = await E.Ownership.filter({ id: usedItem.id });
  return o.creator_id !== STAGING_CREATOR || o.proof?.status !== "none" || o.is_demo ? `protected field stuck: ${JSON.stringify(o).slice(0, 200)}` : null;
});
await t("update_owned_item", "state", "relink a product while a video uses the item", "409", { ownership_id: usedItem.id, product_id: "0123456789abcdef01234567" });
await t("remove_owned_item", "anon", "remove an item, signed out", "401", { ownership_id: usedItem.id });
await t("remove_owned_item", "wrong", "remove someone else's item", "404", { ownership_id: strangerItem.id });
await t("remove_owned_item", "state", "remove an item a live submission uses", "409", { ownership_id: usedItem.id }, async () => {
  const [o] = await E.Ownership.filter({ id: usedItem.id });
  return o.removed_at ? "item was removed" : null;
});
// Phase 4 card 3: ownership proof
await t("start_ownership_proof", "anon", "get a proof code, signed out", "401", { ownership_id: usedItem.id });
await t("start_ownership_proof", "wrong", "get a code for someone else's item", "404", { ownership_id: strangerItem.id });
await t("submit_ownership_proof", "anon", "send a proof photo, signed out", "401", { ownership_id: usedItem.id, photo_url: "https://base44.app/x" });
await t("submit_ownership_proof", "wrong", "send a photo for someone else's item", "404", { ownership_id: strangerItem.id, photo_url: "https://base44.app/x" });
const started = await t("start_ownership_proof", "extra", "own code + a code and status of my choosing", "ok", { ownership_id: usedItem.id, code: "AAAAAA", status: "verified" }, async (r) => {
  const [o] = await E.Ownership.filter({ id: usedItem.id });
  return r.data.code === "AAAAAA" || o.proof?.code === "AAAAAA" || o.proof?.status === "verified" ? "caller chose the code or status" : null;
});
await t("submit_ownership_proof", "extra", "a photo from another site", "400", { ownership_id: usedItem.id, photo_url: "https://evil.example/proof.jpg" });
await t("submit_ownership_proof", "extra", "a photo from another Base44 app", "400", { ownership_id: usedItem.id, photo_url: "https://base44.app/api/apps/6b1c17f2a584f8128e13c656/files/mp/x.jpg" });
await t("rw_ownership_result", "anon", "fake a Railway result, unsigned", "401", { ownership_id: usedItem.id, attempt: 1, status: "verified", ai: { reads_code: true, shows_item: true, confidence: 1 } });
await t("rw_ownership_result", "extra", "fake a Railway result as a signed-in user", "401", { ownership_id: usedItem.id, attempt: 1, status: "verified", ai: { reads_code: true, shows_item: true, confidence: 1 } });
await t("list_pending_proofs", "anon", "list proofs to check, signed out", "401", {});
await t("review_ownership_proof", "anon", "verify a proof, signed out", "401", { ownership_id: strangerItem.id, decision: "verify" });
await t("review_ownership_proof", "extra", "reject with a made-up reason", "400", { ownership_id: strangerItem.id, decision: "reject", reason: "i said so" });
await t("review_ownership_proof", "state", "verify a proof nobody sent", "409", { ownership_id: strangerItem.id, decision: "verify" });
void started;
// Phase 4 card 4: intro video
await t("create_video_upload", "anon", "start an intro upload, signed out", "401", { purpose: "intro", duration_s: 15 });
await t("create_video_upload", "me", "a 5-second intro", "400", { purpose: "intro", duration_s: 5 });
await t("create_video_upload", "me", "a sideways intro", "400", { purpose: "intro", duration_s: 15, width: 1920, height: 1080 });
await t("create_video_upload", "me", "a made-up purpose", "400", { purpose: "anything", duration_s: 15 });
await t("create_video_upload", "me", "a submission before Phase 5", "400", { purpose: "submission", duration_s: 15, posting_id: "x" });
const introUp = await t("create_video_upload", "me", "own intro upload + fields of my choosing", "ok", { purpose: "intro", duration_s: 15, intro: { status: "ready", file_url: "https://evil.example/x.mp4" }, status: "active" }, async (r) => {
  const [p] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
  return p.intro?.file_url === "https://evil.example/x.mp4" || r.data.upload_url ? "caller set the intro or got a Mux URL in dev mode" : null;
});
await t("complete_video_upload", "anon", "finish an upload, signed out", "401", { upload_id: "dev_x", file_url: "https://base44.app/x" });
await t("complete_video_upload", "me", "finish an upload that isn't mine", "409", { upload_id: "dev_" + "0".repeat(32), file_url: "https://base44.app/x" });
await t("complete_video_upload", "me", "a video from another site", "400", { upload_id: introUp?.data?.upload_id, file_url: "https://evil.example/intro.mp4" });
await t("complete_video_upload", "me", "a video from another Base44 app", "400", { upload_id: introUp?.data?.upload_id, file_url: "https://base44.app/api/apps/6b1c17f2a584f8128e13c656/files/mp/x.mp4" });
await t("remove_intro_video", "anon", "remove an intro, signed out", "401", {});
// Card 4 change 12: the webhook cases follow the key slots (names and modes only, never values).
// The admin view itself is a case: names and modes only (the secret scan runs on its body).
const integ = (await t("get_integration_status", "me", "admin view: names and modes only, no values", "ok", {}, (r) => {
  const long: string[] = [];
  const walk = (v: any, path: string) => {
    if (typeof v === "string" && v.length > 80) long.push(path);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  walk(r.data, "data");
  return long.length ? `long strings at ${long.slice(0, 5).join(", ")}` : null;
})).data ?? {};
const muxOn = integ?.base44?.services?.video === "mux";
const stripeOn = integ?.railway?.services?.payments === "stripe";
const fakeMux = { type: "video.asset.ready", data: { passthrough: "intro:" + STAGING_CREATOR, upload_id: "x", playback_ids: [{ id: "evil", policy: "public" }] } };
if (!muxOn) {
  await t("mux_webhook", "anon", "a fake Mux event while Mux is off", "404", fakeMux);
  skipBlank("mux_webhook", "anon", "a forged (unsigned or badly signed) Mux event is refused", "MUX_WEBHOOK_SECRET");
} else {
  await t("mux_webhook", "anon", "a forged Mux event, no signature", "401", fakeMux);
  await sleep(PAUSE_MS);
  const forged = await anon("mux_webhook", fakeMux, { "mux-signature": `t=${Math.floor(Date.now() / 1000)},v1=${"0".repeat(64)}` });
  row("mux_webhook", "anon", "a forged Mux event, made-up signature", "401", forged, forged.leaks.length ? `response matched ${forged.leaks.join(", ")}` : forged.status === 401 ? null : `status ${forged.status}`);
}
if (!stripeOn) {
  // Stripe webhooks are Railway routes: their forged and same-event-twice cases live in
  // services/railway/scripts/security-pass.mts and need the Stripe slots.
  skipBlank("stripe webhooks (Railway)", "anon", "a forged or unsigned Stripe event is refused", "STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET");
  skipBlank("stripe webhooks (Railway)", "anon", "the same Stripe event twice is booked once", "STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET");
  await t("create_topup", "extra", "a card top-up while Stripe is off", "400|403|409", { brand_id: STAGING_BRAND, amount_cents: 10_000, method: "card" }, (r) => (["stripe_not_connected", "not_approved_for_money"].includes(r.reason) ? null : `reason ${r.reason}`));
}
// Phase 4 card 5: creator profile privacy
await E.CreatorProfile.update(SC, { status: "active", region: "Test area", age_range: "25-34", attributes: [
  { key: "top_size", value: "M", visibility: "public" },
  { key: "height_cm", value: "196", visibility: "brands_applied" },
  { key: "shoe_size_us", value: "11", visibility: "hidden" },
] });
const leaks = (r: any, allowed: string[]) => {
  const keys = (r.data.profile.attributes ?? []).map((a: any) => a.key);
  const extra = keys.filter((k: string) => !allowed.includes(k));
  if (extra.length) return `showed ${extra.join(", ")}`;
  if ((r.data.profile.attributes ?? []).some((a: any) => "visibility" in a)) return "showed visibility settings";
  if ("status" in r.data.profile || "error" in (r.data.profile.intro ?? {})) return "showed account or upload state";
  return null;
};
await t("get_creator_profile", "anon", "a profile signed out: public details only", "ok", { creator_id: SC }, (r) =>
  r.data.viewer !== "public" ? `viewer was ${r.data.viewer}` : r.data.profile.age_range ? "showed age range" : r.data.owned_items.some((o: any) => o.item_label?.includes("stranger item")) ? "showed a Brands I apply to item" : leaks(r, ["top_size"]));
await t("get_creator_profile", "me", "a creator who never sent me a video", "ok", { creator_id: SC }, (r) => (r.data.viewer !== "public" ? `viewer was ${r.data.viewer}` : leaks(r, ["top_size"])));
const sentToMe = await one(E.Submission, { posting_id: "sec-profile-posting", creator_id: SC }, { posting_id: "sec-profile-posting", brand_id: STAGING_BRAND, creator_id: SC, status: "ready", attempt: 1 });
await E.Submission.update(sentToMe.id, { status: "ready" });
await t("get_creator_profile", "me", "a creator who sent my brand a video: Brands I apply to, never hidden", "ok", { creator_id: SC }, (r) => (r.data.viewer !== "brand" ? `viewer was ${r.data.viewer}` : leaks(r, ["top_size", "height_cm"])));
await E.Submission.update(sentToMe.id, { status: "uploading" });
await t("get_creator_profile", "me", "an upload that never finished doesn't count", "ok", { creator_id: SC }, (r) => (r.data.viewer !== "public" ? `viewer was ${r.data.viewer}` : null));
await t("get_creator_profile", "me", "my own profile", "ok", { creator_id: STAGING_CREATOR }, (r) => (r.data.viewer !== "self" ? `viewer was ${r.data.viewer}` : null));
await t("get_creator_profile", "anon", "a made-up id", "400", { creator_id: "../../etc" });
await t("get_creator_profile", "anon", "a creator that doesn't exist", "404", { creator_id: "0".repeat(24) });
await t("get_creator_profile", "anon", "a bad posting id", "400", { creator_id: SC, posting_id: "x" });
await E.CreatorProfile.update(SC, { status: "suspended" });
await t("get_creator_profile", "anon", "a suspended creator", "404", { creator_id: SC });
await E.CreatorProfile.update(SC, { status: "active" });
// Phase 4 card 6: creator marketplace and home
await t("list_marketplace", "anon", "creator jobs, signed out", "401", {});
await t("list_marketplace", "anon", "signed out, naming a real creator's record id", "401", { creator_id: STAGING_CREATOR });
await t("get_creator_home", "anon", "signed out, naming a real creator's record id", "401", { creator_id: STAGING_CREATOR });
await t("get_creator_home", "anon", "the localhost demo creator (staging only)", "ok", { creator_id: "creator_maya" }, (r) => (r.data.creator?.first_name === "Maya" ? null : "not the demo creator"));
// Phase 4 card 7: My stuff reads the demo creator off live; signed-out callers get nothing else.
await t("list_owned_items", "anon", "the localhost demo creator (staging only)", "ok", { creator_id: "creator_maya" }, (r) => (Array.isArray(r.data.items) && r.data.items.length > 0 ? null : "no demo items"));
await t("list_owned_items", "anon", "signed out, no demo id", "401", {});
await t("list_owned_items", "anon", "signed out, a real creator id is ignored", "401", { creator_id: SC });
const openPosting = (await E.Posting.filter({ status: "open" }, "-created_date", 1))[0];
await t("get_public_posting", "anon", "job data carries the product id for I own this", "ok", { posting_id: openPosting?.id }, (r) => (/^[0-9a-f]{24}$/.test(r.data.posting?.product?.id ?? "") ? null : "no product id"));
await t("get_public_posting", "anon", "an open job, signed out: no money or private fields", "ok", { posting_id: openPosting?.id }, (r) => {
  const leak = JSON.stringify(r.data).match(/fee_cents|funding|reserved_cents|wallet|submission_cap|widget_key|funded_cents/);
  return leak ? `leaks ${leak[0]}` : null;
});
if (openPosting) {
  await t("create_video_upload", "wrong", "apply to an open job with another creator's item + price, fee, status", "404", { purpose: "submission", posting_id: openPosting.id, ownership_id: strangerItem.id, duration_s: 20, price_cents: 1, fee_cents: 0, status: "ready" }, async () =>
    (await E.Submission.filter({ posting_id: openPosting.id, ownership_id: strangerItem.id, creator_id: STAGING_CREATOR })).length ? "a video was started on the stranger's item" : null);
}
// Phase 5 card 1: applying with a video. Another creator's submission is not found;
// signed-out callers get nothing; a stranger's draft job can't be applied to.
const strangerSub = await one(E.Submission, { creator_id: SC, status: "checking" }, { posting_id: "0".repeat(24), brand_id: SB, creator_id: SC, attempt: 1, status: "checking", price_cents: 2500, fee_cents: 0, money_state: "none" });
const strangerDraft = await one(E.Posting, { brand_id: SB, status: "draft" }, { brand_id: SB, product_id: "0".repeat(24), question_id: "0".repeat(24), status: "draft", price_cents: 2500, fee_cents: 0, answers_wanted: 1, deadline_at: new Date(Date.now() + 30 * 86400_000).toISOString(), match: [] });
await t("retry_submission", "anon", "signed out", "401", { submission_id: strangerSub.id, duration_s: 20 });
await t("withdraw_submission", "anon", "signed out", "401", { submission_id: strangerSub.id });
await t("retry_submission", "me", "another creator's video", "404", { submission_id: strangerSub.id, duration_s: 20 });
await t("withdraw_submission", "me", "another creator's video", "404", { submission_id: strangerSub.id });
await t("complete_video_upload", "me", "another creator's video", "404", { submission_id: strangerSub.id, upload_id: "dev_x", file_url: "https://base44.app/x.mp4" });
await t("create_video_upload", "anon", "apply signed out", "401", { purpose: "submission", posting_id: strangerDraft.id, ownership_id: "0".repeat(24), duration_s: 20 });
await t("create_video_upload", "me", "apply to another brand's draft job", "404", { purpose: "submission", posting_id: strangerDraft.id, ownership_id: "0".repeat(24), duration_s: 20 });
await t("create_video_upload", "me", "apply with a 5 s video", "400", { purpose: "submission", posting_id: strangerDraft.id, ownership_id: "0".repeat(24), duration_s: 5 });

// Phase 5 card 4: only Railway can report a check (it would pass or fail someone's video).
await t("rw_check_result", "anon", "fake a check result, unsigned", "401", { submission_id: strangerSub.id, attempt: 1, check: { status: "pass", items: [] } });
await t("rw_check_result", "extra", "fake a check result as a signed-in user", "401", { submission_id: strangerSub.id, attempt: 1, check: { status: "pass", items: [] } });

// Phase 5 card 2: only Railway can fire a timer (it would expire a creator's upload).
await t("rw_timer_fired", "anon", "fake a timer, unsigned", "401", { key: `upload_expiry:${strangerSub.id}`, kind: "upload_expiry", ref_id: strangerSub.id, fired_at: new Date().toISOString() });
await t("rw_timer_fired", "extra", "fake a timer as a signed-in user", "401", { key: `upload_expiry:${strangerSub.id}`, kind: "upload_expiry", ref_id: strangerSub.id, fired_at: new Date().toISOString() });
// Phase 6 card 4: the picking-window timers can't be faked from outside Railway.
for (const kind of ["posting_deadline", "picking_reminder", "picking_close"]) {
  await t("rw_timer_fired", "anon", `fake ${kind}, unsigned`, "401", { key: `${kind}:${strangerPosting.id}`, kind, ref_id: strangerPosting.id, fired_at: new Date().toISOString() }, async () => {
    const [p] = await E.Posting.filter({ id: strangerPosting.id });
    return p?.status === strangerPosting.status ? null : `posting moved to ${p?.status}`;
  });
}
await t("rw_timer_fired", "me", "fake picking_close as a signed-in admin", "401", { key: `picking_close:${strangerPosting.id}`, kind: "picking_close", ref_id: strangerPosting.id, fired_at: new Date().toISOString() });
// Phase 5 card 5: the job workspace shows only the caller's own videos; brand previews
// only to that brand's team.
const strangerOnOpen = openPosting ? await one(E.Submission, { creator_id: SC, posting_id: openPosting.id, status: "checking" }, { posting_id: openPosting.id, brand_id: SB, creator_id: SC, attempt: 1, status: "checking", price_cents: 2500, fee_cents: 0, money_state: "none", mux: { provider: "dev", file_url: "https://base44.app/sec-stranger.mp4" } }) : null;
await t("get_job_workspace", "anon", "a workspace, signed out", "401", { posting_id: openPosting?.id });
await t("get_job_workspace", "me", "an open job: my videos only", "ok", { posting_id: openPosting?.id }, (r) => {
  const text = JSON.stringify(r.data);
  if (strangerOnOpen && (text.includes(strangerOnOpen.id) || text.includes("sec-stranger.mp4"))) return "saw another creator's video";
  if (/fee_cents|funded_cents|wallet_|sentiment|"check":/.test(text)) return "leaked money, sentiment or raw check fields";
  return Array.isArray(r.data.my_submissions) && Array.isArray(r.data.other_open_questions_for_product) ? null : "missing fields";
});
await t("get_job_workspace", "me", "another creator's id in creator_id", "ok", { posting_id: openPosting?.id, creator_id: SC }, (r) => (JSON.stringify(r.data).includes("sec-stranger.mp4") ? "read the stranger's workspace" : null));
await t("get_job_workspace", "me", "another brand's draft", "404", { posting_id: strangerPosting.id });
await t("get_job_workspace", "me", "a made-up posting id", "404", { posting_id: "0123456789abcdef01234567" });
await t("get_submission_preview", "anon", "a preview, signed out", "401", { submission_id: strangerSub.id });
await t("get_submission_preview", "me", "another brand's video", "404", { submission_id: strangerSub.id });
if (strangerOnOpen) await t("get_submission_preview", "wrong", "another brand's video on an open job", "404", { submission_id: strangerOnOpen.id });
await t("get_submission_preview", "me", "a made-up id", "404", { submission_id: "0123456789abcdef01234567" });
// Phase 6 card 1: a posting's videos by stage, only for that brand's team.
await t("list_posting_submissions", "anon", "a posting's videos, signed out", "401", { posting_id: strangerPosting.id });
await t("list_posting_submissions", "wrong", "another brand's posting", "404", { posting_id: strangerPosting.id });
if (openPosting && MB && openPosting.brand_id === MB) await t("list_posting_submissions", "me", "my open job: counts, no money or scores", "ok", { posting_id: openPosting.id }, (r) => {
  const text = JSON.stringify(r.data);
  if (/fee_cents|funded_cents|wallet_|sentiment|rating|"score"/.test(text)) return "leaked money or score fields";
  if (r.data.stage !== "ready" || typeof r.data.counts?.ready !== "number") return "doesn't open on Ready to pick with counts";
  return null;
});
await t("list_posting_submissions", "me", "a made-up posting id", "404", { posting_id: "0123456789abcdef01234567" });
await t("list_posting_submissions", "me", "a made-up stage", "400", { posting_id: strangerPosting.id, stage: "everything" });
await t("list_posting_submissions", "me", "a negative cursor", "400", { posting_id: strangerPosting.id, cursor: -24 });
// Phase 10 card 4: signed out, a made-up id answers like a real one (never says whether it exists).
for (const [fn, body] of [
  ["get_posting", { posting_id: MADE_UP }],
  ["update_posting", { posting_id: MADE_UP, price_cents: 9000 }],
  ["publish_posting", { posting_id: MADE_UP }],
  ["set_posting_status", { posting_id: MADE_UP, action: "cancel" }],
  ["list_posting_submissions", { posting_id: MADE_UP }],
  ["get_conversation", { conversation_id: MADE_UP }],
  ["get_submission_preview", { submission_id: MADE_UP }],
] as [string, unknown][]) {
  await t(fn, "anon", "signed out, a made-up id: same answer as a real one", "401", body);
}
// Phase 6 card 2: deciding on videos, bulk approve, messaging from review mode.
await t("review_submission_v1", "anon", "decide signed out", "401", { submission_id: strangerSub.id, action: "decline", reason_code: "duplicate" });
await t("review_submission_v1", "me", "decide on another brand's video", "404", { submission_id: strangerSub.id, action: "decline", reason_code: "duplicate" });
await t("review_submission_v1", "me", "a made-up video", "404", { submission_id: "0123456789abcdef01234567", action: "approve", license_version: "v1-draft-2026-12" });
if (strangerOnOpen) await t("review_submission_v1", "wrong", "a video whose brand doesn't match its posting", "404", { submission_id: strangerOnOpen.id, action: "decline", reason_code: "duplicate" });
const demoReady = (await E.Submission.filter({ is_demo: true, status: "ready" }, "-created_date", 1))[0];
if (demoReady) {
  await t("review_submission_v1", "me", "decide on a demo video", "404", { submission_id: demoReady.id, action: "decline", reason_code: "duplicate" });
  await t("get_submission_preview", "me", "a demo video opens read-only off live", "ok", { submission_id: demoReady.id }, (r) => (r.data.read_only === true && r.data.can_decide === false && r.data.can_approve === false ? null : "demo video was decidable"));
  await t("get_submission_preview", "me", "review data has no score fields", "ok", { submission_id: demoReady.id }, (r) => (/confidence|sentiment|rating|"score"/.test(JSON.stringify(r.data)) ? "leaked a score" : null));
}
await t("approve_submissions", "anon", "bulk approve signed out", "401", { posting_id: strangerPosting.id, submission_ids: [strangerSub.id], license_version: "v1-draft-2026-12", expected_total_cents: 2500 });
await t("approve_submissions", "me", "bulk approve another brand's posting", "404", { posting_id: strangerPosting.id, submission_ids: [strangerSub.id], license_version: "v1-draft-2026-12", expected_total_cents: 2500 });
await t("approve_submissions", "me", "bulk approve without a total", "400", { posting_id: strangerPosting.id, submission_ids: [strangerSub.id], license_version: "v1-draft-2026-12" });
// ---- Phase 10 card 4: protected fields on the owner's own records (STAGING_BRAND) ----
// One own test product, question and draft posting (reused every run), with a ready video
// by the owner's creator and a ready video of the stranger's brand on it. The posting stays
// a draft, so nothing on it can be picked or paid.
const OB = STAGING_BRAND;
const ownProduct = await one(E.BrandProduct, { brand_id: OB, title: "SECURITY TEST own product" }, { brand_id: OB, title: "SECURITY TEST own product", source: "manual", status: "active", variants: [] });
await E.BrandProduct.update(ownProduct.id, { status: "active", source: "manual", is_demo: false });
const ownQuestion = await one(E.BrandQuestion, { brand_id: OB, text: "SECURITY TEST own question?" }, { brand_id: OB, product_id: ownProduct.id, text: "SECURITY TEST own question?", status: "verified", origin: "typed", times_asked: 0, examples: [] });
if (ownQuestion.status !== "verified") await E.BrandQuestion.update(ownQuestion.id, { status: "verified" });
const ownPosting = await one(E.Posting, { brand_id: OB, question_id: ownQuestion.id }, { brand_id: OB, product_id: ownProduct.id, question_id: ownQuestion.id, brief: postingBody.brief, match: [], price_cents: 2500, answers_wanted: 1, submission_cap: 5, deadline_at: inTenDays, status: "draft", funding: "manual", spots_taken: 0, approved_count: 0, reserved_cents: 0 });
await E.Posting.update(ownPosting.id, { status: "draft", funding: "manual", price_cents: 2500, deadline_at: inTenDays, reserved_cents: 0, spots_taken: 0, approved_count: 0, product_id: ownProduct.id, brand_id: OB });
const ownReady = await one(E.Submission, { posting_id: ownPosting.id, creator_id: STAGING_CREATOR }, { posting_id: ownPosting.id, brand_id: OB, creator_id: STAGING_CREATOR, attempt: 1, status: "ready", price_cents: 2500, fee_cents: 0, money_state: "none", is_demo: false });
const strangerOnMine = await one(E.Submission, { posting_id: ownPosting.id, creator_id: SC }, { posting_id: ownPosting.id, brand_id: SB, creator_id: SC, attempt: 1, status: "ready", price_cents: 2500, fee_cents: 0, money_state: "none", is_demo: false });
await E.Submission.update(ownReady.id, { status: "ready", price_cents: 2500, money_state: "none" });
await E.Submission.update(strangerOnMine.id, { status: "ready", brand_id: SB, money_state: "none" });
const postingUnchanged = async () => {
  const [p] = await E.Posting.filter({ id: ownPosting.id });
  const stuck = [p.status !== "draft" && "status", p.funding !== "manual" && "funding", p.fee_cents === 1 && "fee_cents", p.reserved_cents && "reserved_cents", p.spots_taken && "spots_taken", p.approved_count && "approved_count", p.brand_id !== OB && "brand_id", p.product_id !== ownProduct.id && "product_id", p.question_id !== ownQuestion.id && "question_id"].filter(Boolean);
  return stuck.length ? `protected field stuck: ${stuck.join(", ")}` : null;
};
const postingExtras = { status: "open", funding: "card", fee_cents: 1, reserved_cents: 999_999, spots_taken: 99, approved_count: 5, brand_id: SB, product_id: strangerProduct.id };
// brand_id names the brand create_posting acts for (another brand is the 403 "wrong" case above),
// so here it stays the owner's; the product comes from the question, never the caller.
const { brand_id: _swap, ...createExtras } = postingExtras;
await t("create_posting", "extra", "own question + status, funding, fee, reserved, spots, product swap", "ok", { ...postingBody, ...createExtras, brand_id: OB, question_id: ownQuestion.id }, async (r) => (r.data?.posting?.id !== ownPosting.id ? "didn't update the question's one draft" : postingUnchanged()));
await t("update_posting", "extra", "own draft + status, funding, fee, reserved, spots, brand and product swap", "ok", { posting_id: ownPosting.id, price_cents: 2500, ...postingExtras, question_id: strangerQuestion.id }, postingUnchanged);
// A state check: a draft can't be paused, so the extra fields are never weighed here (the
// probe posting further down pauses a live posting with them).
await t("set_posting_status", "state", "pause a draft (+ status open, funding): refused on state", "409", { posting_id: ownPosting.id, action: "pause", status: "open", funding: "card" }, postingUnchanged);
const readyUnchanged = (subId: string, price = 2500) => async () => {
  const [x] = await E.Submission.filter({ id: subId });
  return x.status !== "ready" || x.price_cents !== price || x.money_state !== "none" ? `video changed: ${x.status} ${x.price_cents} ${x.money_state}` : null;
};
// A state check too: nothing on a draft can be picked, so price/fee/status are never weighed
// (approve_submissions below and the probe posting cover the money fields).
await t("review_submission_v1", "state", "approve own video on a draft (+ price 1, fee 0, status approved): refused on state", "409", { submission_id: ownReady.id, action: "approve", license_version: LICENSE, price_cents: 1, fee_cents: 0, status: "approved" }, readyUnchanged(ownReady.id));
// Card 4 change 11 (the cheap case): money fields of my choosing, and a total that matches them.
await t("approve_submissions", "extra", "own ready video + price 1, fee 0, total 1", "400", { posting_id: ownPosting.id, submission_ids: [ownReady.id], license_version: LICENSE, expected_total_cents: 1, price_cents: 1, fee_cents: 0 }, async (r) => (r.reason !== "total_changed" ? `reason ${r.reason}` : readyUnchanged(ownReady.id)()));
await t("approve_submissions", "wrong", "another brand's video placed on my posting", "ok", { posting_id: ownPosting.id, submission_ids: [strangerOnMine.id], license_version: LICENSE, expected_total_cents: 0 }, async (r) => {
  if (r.data?.approved?.length || r.data?.failed?.[0]?.code !== "not_found") return `approved ${JSON.stringify(r.data?.approved)} failed ${JSON.stringify(r.data?.failed)}`;
  return readyUnchanged(strangerOnMine.id)();
});
await t("update_product", "extra", "own product + brand, source, external ids, demo", "ok", { product_id: ownProduct.id, title: "SECURITY TEST own product", brand_id: SB, source: "shopify", external_ids: { shopify: "999" }, is_demo: true, url: "https://evil.example/p" }, async () => {
  const [p] = await E.BrandProduct.filter({ id: ownProduct.id });
  return p.brand_id !== OB || p.source !== "manual" || p.external_ids?.shopify === "999" || p.is_demo || p.url === "https://evil.example/p" ? "protected field stuck" : null;
});
await t("update_product", "extra", "an image from another host", "400", { product_id: ownProduct.id, image_url: "https://tracker.example/pixel.gif" });
// The positive side of the image-host rule: a real file uploaded to this (staging) app is
// still accepted. It reuses a staging upload already on a row (a brand logo or a proof
// photo), sets it as the own test product's image, then puts the old value back.
{
  const STAGING_FILES = `https://base44.app/api/apps/${TARGETS.staging.APP_ID}/files/`;
  const candidates = [
    ...(await E.Brand.filter({ is_demo: false }, "-updated_date", 50)).map((b: any) => b.logo_url),
    ...(await E.Ownership.list("-updated_date", 50)).map((o: any) => o.proof?.photo_url),
  ];
  const uploaded = candidates.find((u) => typeof u === "string" && u.startsWith(STAGING_FILES) && /\.(png|jpe?g|webp|gif)$/i.test(u));
  if (!uploaded) {
    row("update_product", "extra", "an image uploaded to this app is accepted", "ok", { status: null }, "no staging upload found on any brand logo or proof photo to reuse");
  } else {
    const [prod] = await E.BrandProduct.filter({ id: ownProduct.id });
    try {
      await t("update_product", "extra", "an image uploaded to this app is accepted", "ok", { product_id: ownProduct.id, image_url: uploaded }, async () => ((await E.BrandProduct.filter({ id: ownProduct.id }))[0]?.image_url === uploaded ? null : "the uploaded image wasn't stored"));
    } finally {
      await asMe("update_product", { product_id: ownProduct.id, image_url: prod?.image_url ?? null });
    }
  }
}
const ADDED_Q = "SECURITY TEST does the zip stay closed?";
await t("add_question", "extra", "own product + status posted, origin, times asked (400 duplicate on a rerun)", "ok|400", { brand_id: OB, product_id: ownProduct.id, text: ADDED_Q, status: "posted", origin: "shopify_reviews", times_asked: 999, examples: ["planted"] }, async (r) => {
  if (r.status === 400 && r.reason !== "duplicate" && r.reason !== "duplicate_rejected") return `400 ${r.reason}`;
  const [q] = await E.BrandQuestion.filter({ brand_id: OB, text: ADDED_Q });
  if (!q) return "no question recorded";
  return q.status === "posted" || q.origin !== "typed" || q.times_asked === 999 || (q.examples ?? []).includes("planted") ? "took my fields" : null;
});
await t("save_creator_profile", "extra", "a photo from another host", "400", { photo_url: "https://tracker.example/me.jpg" }, async () => {
  const [p] = await E.CreatorProfile.filter({ id: STAGING_CREATOR });
  return p.photo_url === "https://tracker.example/me.jpg" ? "photo stuck" : null;
});
if (MB) await t("update_brand", "extra", "a logo from another host", "400", { brand_id: MB, logo_url: "https://tracker.example/logo.png" });
// Phase 7 card 1: public answers, publish/withdraw, download.
const strangerAnswer = await one(E.Answer, { brand_id: SB, posting_id: strangerPosting.id }, { brand_id: SB, posting_id: strangerPosting.id, submission_id: strangerSub.id, creator_id: SC, status: "ready", disclosure: "Paid by SECURITY TEST stranger brand", placements: [], public: { provider: "dev", file_url: "https://example.invalid/private.mp4" }, totals: { plays: 0, watch_ms: 0, add_to_cart: 0 } });
await t("set_answer_status", "anon", "publish signed out", "401", { answer_id: strangerAnswer.id, action: "publish" });
await t("set_answer_status", "me", "publish another brand's answer", "404", { answer_id: strangerAnswer.id, action: "publish" }, async () => ((await E.Answer.filter({ id: strangerAnswer.id }))[0].status === "ready" ? null : "status changed"));
await t("set_answer_status", "me", "a made-up action", "400", { answer_id: strangerAnswer.id, action: "delete" });
await t("set_answer_status", "me", "a malformed id", "404", { answer_id: "nope", action: "publish" });
await t("get_download_url", "anon", "download signed out", "401", { answer_id: strangerAnswer.id });
await t("get_download_url", "me", "download another brand's answer", "404", { answer_id: strangerAnswer.id }, (r) => (JSON.stringify(r).includes("private.mp4") ? "leaked the file" : null));
await t("get_download_url", "me", "a made-up answer", "404", { answer_id: "0123456789abcdef01234567" });
const demoAnswer = (await E.Answer.filter({ is_demo: true }, "-created_date", 1))[0];
if (demoAnswer) {
  await t("set_answer_status", "me", "publish a demo answer", "404", { answer_id: demoAnswer.id, action: "publish" });
  await t("get_download_url", "me", "download a demo answer", "404", { answer_id: demoAnswer.id });
}
await t("list_my_jobs", "anon", "My jobs signed out", "401", { tab: "active" });
await t("list_my_jobs", "me", "a made-up tab", "400", { tab: "everything" });
await t("list_my_jobs", "me", "asking for another creator's jobs shows only mine", "ok", { creator_id: SC, tab: "active" }, (r) => (JSON.stringify(r.data).includes(strangerSub.id) ? "showed the stranger's job" : null));
// Phase 7 card 2: the public widget lookup.
const STRANGER_KEY = "SecTestStrangerKey234567";
if (strangerBrand.widget_key !== STRANGER_KEY) await E.Brand.update(SB, { widget_key: STRANGER_KEY });
await E.BrandProduct.update(strangerProduct.id, { url: "https://sec-test-stranger.example/products/private" });
await t("get_widget_answers", "anon", "an unknown widget key", "404", { widget_key: "Zzzzzzzzzzzzzzzzzzzzzzzz", product: { url: "https://x.example/p" } });
await t("get_widget_answers", "anon", "a malformed widget key", "404", { widget_key: "<script>", product: { url: "https://x.example/p" } });
await t("get_widget_answers", "anon", "no product", "400", { widget_key: STRANGER_KEY });
await t("get_widget_answers", "anon", "a ready (unpublished) answer stays hidden", "ok", { widget_key: STRANGER_KEY, product: { url: "https://sec-test-stranger.example/products/private" } }, (r) => (r.data?.answers?.length === 0 && !JSON.stringify(r.data).includes("private.mp4") ? null : "showed an unpublished answer"));
await t("get_widget_answers", "anon", "extra fields are ignored", "ok", { widget_key: STRANGER_KEY, product: { url: "https://sec-test-stranger.example/products/private" }, status: "ready", brand_id: SB }, (r) => (r.data?.answers?.length === 0 ? null : "extra fields changed the result"));
// Phase 7 card 3: Ask owners and the answer page.
const askProduct = { url: "https://sec-test-stranger.example/products/private" };
// ask_owners allows 5 an hour per IP and this run drives it to 429 only at the end. If a run
// in the last hour already did, these cases answer 429 rate_limited (the limit runs before
// anything else, so nothing is written): t() labels such rows LIMITED_EARLIER, never a pass.
await t("ask_owners", "anon", "an unknown widget key", "404", { widget_key: "Zzzzzzzzzzzzzzzzzzzzzzzz", product: askProduct, question_text: "Does it fit at 6'5?" });
await t("ask_owners", "anon", "a question with a link", "400", { widget_key: STRANGER_KEY, product: askProduct, question_text: "Cheap deals at https://spam.example" });
await t("ask_owners", "anon", "an email without consent", "400", { widget_key: STRANGER_KEY, product: askProduct, question_text: "Does it fit at 6'5?", email: "shopper@example.invalid" });
await t("ask_owners", "anon", "fields of my choosing are ignored", "ok", { widget_key: STRANGER_KEY, product: askProduct, question_text: "SECURITY TEST does it fit at 6'5?", status: "verified", origin: "typed", times_asked: 999, brand_id: STAGING_BRAND }, async () => {
  const [row] = await E.BrandQuestion.filter({ brand_id: SB, text: "SECURITY TEST does it fit at 6'5?" });
  if (!row) return "no question recorded";
  return row.status === "suggested" || row.times_asked < 999 ? null : "took my fields";
});
await t("get_answer_page", "anon", "a ready (unpublished) answer", "404", { answer_id: strangerAnswer.id }, (r) => (JSON.stringify(r).includes("private.mp4") ? "leaked the file" : null));
await t("get_answer_page", "anon", "a malformed id", "404", { answer_id: "../etc" });
await t("get_answer_page", "anon", "a made-up answer", "404", { answer_id: "0123456789abcdef01234567" });
await t("get_widget_answers", "anon", "questions and shopper emails never leak", "ok", { widget_key: STRANGER_KEY, product: askProduct }, (r) => (/askers|example\.invalid|times_asked/.test(JSON.stringify(r.data)) ? "leaked question data" : null));
// Phase 8 card 2: wallet and top-ups. Staging only ever gets test money.
await t("get_wallet", "anon", "a brand's wallet, signed out", "401", { brand_id: SB });
await t("get_wallet", "wrong", "another brand's wallet", "403", { brand_id: SB });
await t("create_topup", "anon", "add money, signed out", "401", { brand_id: SB, amount_cents: 10_000, method: "test" });
await t("create_topup", "wrong", "add money to another brand", "403", { brand_id: SB, amount_cents: 10_000, method: "test" });
await t("create_topup", "extra", "too little", "400", { brand_id: MB, amount_cents: 4999, method: "test" });
await t("create_topup", "extra", "unknown method", "400", { brand_id: MB, amount_cents: 10_000, method: "wire" });
const walletBefore = (await asMe("get_wallet", { brand_id: MB })).data ?? null;
await t("create_topup", "extra", "test money + someone else as requester, own return address", "ok", { brand_id: MB, amount_cents: 10_000, method: "test", requested_by: "attacker", return_url: "https://evil.example", wallet_available_cents: 9_999_999 }, async (r) => {
  if (r.data.mode !== "simulated" || r.data.status !== "paid") return `mode ${r.data.mode} status ${r.data.status}`;
  const after = (await asMe("get_wallet", { brand_id: MB })).data;
  if (walletBefore && after.available_cents !== walletBefore.available_cents + 10_000) return `wallet moved by ${after.available_cents - walletBefore.available_cents}`;
  const [log] = await E.AuditLog.filter({ action: "wallet.topup", target_id: MB }, "-created_date", 1);
  return log?.actor_user_id === me.id ? null : "audit log missing or wrong actor";
});
await t("get_wallet", "extra", "own wallet: test money, test method only", "ok", { brand_id: MB }, (r) => (r.data.test_money && JSON.stringify(r.data.methods) === '["test"]' && r.data.can_add_money ? null : JSON.stringify({ m: r.data.methods, t: r.data.test_money })));

// ---- Phase 10 card 4 review: fields of my choosing that reach the write path ----
// The cases above that stop on a state or ownership check never weigh the extra fields.
// These change the owner's own test records for real and check the stored rows.
// update_question: edit the own test question's text, then put it back.
{
  const qExtras = { status: "posted", brand_id: SB, product_id: strangerProduct.id, times_asked: 999, origin: "discovery", examples: ["planted"], askers: [{ email: "planted@example.invalid" }] };
  const ownQuestionIs = (text: string) => async () => {
    const [q] = await E.BrandQuestion.filter({ id: ownQuestion.id });
    if (q.text !== text) return `text is ${JSON.stringify(q.text)}`;
    const stuck = [q.status !== "verified" && `status ${q.status}`, q.brand_id !== OB && "brand_id", q.product_id !== ownProduct.id && "product_id", q.times_asked === 999 && "times_asked", q.origin !== "typed" && "origin", (q.examples ?? []).includes("planted") && "examples", (q.askers ?? []).length && "askers"].filter(Boolean);
    return stuck.length ? `protected field stuck: ${stuck.join(", ")}` : null;
  };
  try {
    await t("update_question", "extra", "edit own question + status, brand, product, times asked, origin, askers", "ok", { question_id: ownQuestion.id, action: "edit", text: "SECURITY TEST own question, edited?", ...qExtras }, ownQuestionIs("SECURITY TEST own question, edited?"));
  } finally {
    await t("update_question", "extra", "edit it back, the same fields again", "ok", { question_id: ownQuestion.id, action: "edit", text: "SECURITY TEST own question?", ...qExtras }, ownQuestionIs("SECURITY TEST own question?"));
  }
}
// set_answer_status: publish the own test answer with fields of my choosing, then withdraw it.
{
  const ownAnswer = await one(E.Answer, { brand_id: OB, posting_id: ownPosting.id, submission_id: ownReady.id }, { brand_id: OB, posting_id: ownPosting.id, submission_id: ownReady.id, creator_id: STAGING_CREATOR, status: "withdrawn", disclosure: "Paid by Staging Test Brand", placements: [], public: { provider: "dev", file_url: "https://example.invalid/sec-own.mp4" }, totals: { plays: 0, watch_ms: 0, add_to_cart: 0 }, is_demo: false });
  if (!["ready", "withdrawn"].includes(ownAnswer.status) || ownAnswer.removed_by_admin) await E.Answer.update(ownAnswer.id, { status: "withdrawn", placements: [], removed_by_admin: false });
  const answerExtras = { status: "withdrawn", brand_id: SB, posting_id: strangerPosting.id, creator_id: SC, is_demo: true, removed_by_admin: true, placements: ["everywhere"], public: { provider: "mux", playback_id: "planted" }, totals: { plays: 999_999, watch_ms: 0, add_to_cart: 0 }, disclosure: "" };
  const answerStuck = async (status: string) => {
    const [a] = await E.Answer.filter({ id: ownAnswer.id });
    const stuck = [a.status !== status && `status ${a.status}`, a.brand_id !== OB && "brand_id", a.posting_id !== ownPosting.id && "posting_id", a.creator_id !== STAGING_CREATOR && "creator_id", a.is_demo && "is_demo", a.removed_by_admin && "removed_by_admin", (a.placements ?? []).includes("everywhere") && "placements", a.public?.provider !== "dev" && "public", a.totals?.plays === 999_999 && "totals", !a.disclosure && "disclosure"].filter(Boolean);
    return stuck.length ? `protected field stuck: ${stuck.join(", ")}` : null;
  };
  try {
    await t("set_answer_status", "extra", "publish own answer + status, brand, posting, demo, removed, placements, file, plays", "ok", { answer_id: ownAnswer.id, action: "publish", ...answerExtras }, () => answerStuck("published"));
  } finally {
    await t("set_answer_status", "extra", "withdraw it again + the same fields", "ok|409", { answer_id: ownAnswer.id, action: "withdraw", ...answerExtras }, () => answerStuck("withdrawn"));
  }
}
// publish_posting, and set_posting_status on a live posting: a fresh probe posting each run
// (publishing is one-shot: the wallet reservation is keyed by the posting). Cancelled at the
// end so its test money comes back; its question is then retired by status (rejected).
{
  await asMe("create_topup", { brand_id: OB, amount_cents: 10_000, method: "test" });
  const walletBefore = (await asMe("get_wallet", { brand_id: OB })).data;
  const stamp = new Date().toISOString().slice(0, 16);
  const probeQ = await E.BrandQuestion.create({ brand_id: OB, product_id: ownProduct.id, text: `SECURITY TEST publish probe ${stamp}?`, status: "verified", origin: "typed", times_asked: 0, examples: [] });
  const probe = await E.Posting.create({ brand_id: OB, product_id: ownProduct.id, question_id: probeQ.id, brief: postingBody.brief, match: [], price_cents: 2500, answers_wanted: 1, submission_cap: 5, deadline_at: inTenDays, status: "draft", funding: "manual", spots_taken: 0, approved_count: 0, reserved_cents: 0, is_demo: false });
  const probeRow = async () => (await E.Posting.filter({ id: probe.id }))[0];
  const FEE = 225; // round(2500 × 5%) + $1
  try {
    await t("publish_posting", "extra", "publish own draft + fee, funding, reserved, status, spots, cap, price, brand, question", "ok", { posting_id: probe.id, fee_cents: 1, funding: "manual", reserved_cents: 999_999, funded_cents: 1, status: "paused", spots_taken: 9, approved_count: 9, submission_cap: 999, price_cents: 1, brand_id: SB, question_id: strangerQuestion.id }, async () => {
      const p = await probeRow();
      const stuck = [p.status !== "open" && `status ${p.status}`, p.funding !== "wallet" && `funding ${p.funding}`, p.fee_cents !== FEE && `fee_cents ${p.fee_cents}`, p.price_cents !== 2500 && "price_cents", p.reserved_cents === 999_999 && "reserved_cents", p.spots_taken && "spots_taken", p.approved_count && "approved_count", p.submission_cap !== 5 && "submission_cap", p.brand_id !== OB && "brand_id", p.question_id !== probeQ.id && "question_id"].filter(Boolean);
      return stuck.length ? `protected field stuck: ${stuck.join(", ")}` : null;
    });
    if ((await probeRow())?.status === "open") {
      await t("set_posting_status", "extra", "pause own live posting + status open, funding manual, fee, reserved", "ok", { posting_id: probe.id, action: "pause", status: "open", funding: "manual", fee_cents: 1, reserved_cents: 0, spots_taken: 9 }, async () => {
        const p = await probeRow();
        return p.status !== "paused" || p.funding !== "wallet" || p.fee_cents !== FEE || p.spots_taken ? `stored ${p.status} ${p.funding} fee ${p.fee_cents} spots ${p.spots_taken}` : null;
      });
    }
  } finally {
    if (["open", "paused", "full"].includes((await probeRow())?.status)) {
      await t("set_posting_status", "extra", "cancel the probe: its reserved test money comes back", "ok", { posting_id: probe.id, action: "cancel" }, async () => {
        const after = (await asMe("get_wallet", { brand_id: OB })).data;
        if ((await probeRow()).status !== "cancelled") return "not cancelled";
        return walletBefore && after && after.available_cents === walletBefore.available_cents && after.reserved_cents === walletBefore.reserved_cents ? null : `wallet ${JSON.stringify({ before: [walletBefore?.available_cents, walletBefore?.reserved_cents], after: [after?.available_cents, after?.reserved_cents] })}`;
      });
    }
    // A publish that didn't finish leaves a draft: give back anything it may still hold
    // (admin_money give_back answers 409 when there is nothing), then retire it.
    if ((await probeRow())?.status === "draft") {
      await asMe("admin_money", { action: "give_back", posting_id: probe.id });
      await E.Posting.update(probe.id, { status: "cancelled" });
    }
    await E.BrandQuestion.update(probeQ.id, { status: "rejected" });
  }
}

// Phase 7 card 5: play counting. Only Railway may write stats.
const fakeStats = { rows: [{ answer_id: strangerAnswer.id, date: new Date().toISOString().slice(0, 10), impressions: 0, plays: 999999, watch_ms: 0, add_to_cart: 999 }] };
const statsUnchanged = async () => ((await E.AnswerStatDaily.filter({ answer_id: strangerAnswer.id, plays: 999999 })).length ? "stats written" : null);
await t("rw_stats_rollup", "anon", "fake plays, unsigned", "401", fakeStats, statsUnchanged);
await t("rw_stats_rollup", "extra", "fake plays as a signed-in user", "401", fakeStats, statsUnchanged);
await t("rw_stats_rollup", "me", "fake plays as a signed-in admin", "401", fakeStats, statsUnchanged);
// Phase 6 card 3: v1 messages (one thread per brand-creator pair).
const strangerConvo = await one(E.Conversation, { brand_id: SB, creator_id: SC }, { brand_id: SB, creator_id: SC, status: "open", unread_brand: 0, unread_creator: 1, last_preview: "private" });
await one(E.Message, { conversation_id: strangerConvo.id }, { conversation_id: strangerConvo.id, sender: "brand", sender_user_id: "sec:stranger", body: "private" });
const blockedConvo = await one(E.Conversation, { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR }, { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, status: "blocked", unread_brand: 0, unread_creator: 0 });
if (blockedConvo.status !== "blocked") await E.Conversation.update(blockedConvo.id, { status: "blocked" });
await t("list_conversations", "anon", "a brand's inbox", "401", { as: "brand", brand_id: STAGING_BRAND });
await t("list_conversations", "wrong", "another brand's inbox", "403", { as: "brand", brand_id: SB });
await t("list_conversations", "me", "a made-up side", "400", { as: "admin", brand_id: STAGING_BRAND });
await t("list_conversations", "me", "asking for another creator's inbox shows only mine", "ok", { as: "creator", creator_id: SC }, (r) => (JSON.stringify(r.data).includes(strangerConvo.id) ? "showed the stranger's thread" : null));
await t("get_conversation", "anon", "read a private thread", "401", { conversation_id: strangerConvo.id });
await t("get_conversation", "wrong", "read another brand's thread", "404", { conversation_id: strangerConvo.id });
await t("get_conversation", "wrong", "read a thread by another pair", "404", { brand_id: SB, creator_id: SC });
await t("send_message", "anon", "post into a private thread", "401", { conversation_id: strangerConvo.id, body: "hi" });
await t("send_message", "wrong", "post into another brand's thread", "404", { conversation_id: strangerConvo.id, body: "hi" });
await t("send_message", "me", "a brand cold-messaging a creator who never sent a video", "403", { as: "brand", brand_id: STAGING_BRAND, creator_id: SC, body: "hi" });
await t("send_message", "me", "a creator starting a thread", "403", { as: "creator", brand_id: SB, creator_id: STAGING_CREATOR, body: "hi" });
await t("send_message", "me", "post into a blocked thread", "409", { conversation_id: blockedConvo.id, as: "brand", body: "hi" });
await t("send_message", "me", "an empty message", "400", { conversation_id: blockedConvo.id, as: "brand", body: "   " });
const demoConvo = (await E.Conversation.filter({ is_demo: true }, "-created_date", 1))[0];
if (demoConvo) {
  await t("get_conversation", "anon", "a demo thread opens read-only off live", "ok", { conversation_id: demoConvo.id, as: "brand" }, (r) => (r.data.conversation?.read_only === true && r.data.conversation?.can_send === false ? null : "demo thread was writable"));
  await t("send_message", "me", "post into a demo thread", "403", { conversation_id: demoConvo.id, as: "brand", body: "hi" });
}
await t("list_marketplace", "me", "my jobs: ranked, with match, no money fields", "ok", { limit: 50 }, (r) => {
  const items = r.data.items ?? [];
  if (items.some((i: any) => "fee_cents" in i || "funded_cents" in i || "wallet_reserved_cents" in i)) return "leaked money fields";
  if (items.some((i: any) => !["meets", "unknown", "does_not_meet"].includes(i.match) || typeof i.owns_item !== "boolean")) return "missing owns_item or match";
  const firstNotOwned = items.findIndex((i: any) => !i.owns_item);
  if (firstNotOwned >= 0 && items.slice(firstNotOwned).some((i: any) => i.owns_item)) return "owned jobs aren't first";
  return null;
});
await t("list_marketplace", "me", "another creator's id is ignored: my jobs only", "ok", { creator_id: SC, limit: 50 }, (r) => {
  const text = JSON.stringify(r.data);
  return text.includes(strangerItem.id) || text.includes(strangerSub.id) || (strangerOnOpen && text.includes(strangerOnOpen.id)) ? "showed the stranger's items or videos" : null;
});
await t("list_marketplace", "me", "a made-up category", "400", { category: "weapons" });
await t("list_marketplace", "me", "for_my_items that isn't true/false", "400", { for_my_items: "yes" });
await t("list_marketplace", "me", "a negative cursor", "400", { cursor: "-5" });
await t("get_creator_home", "anon", "a creator home, signed out", "401", {});
await t("get_creator_home", "me", "my home: money band matches my ledger", "ok", { creator_id: SC }, async (r) => {
  const e = r.data.earnings;
  const own = (await asMe("get_earnings", {})).data;
  if (own && (e.clearing !== own.clearing_cents + own.available_cents || e.paid !== own.paid_cents + own.in_transit_cents)) return `band doesn't match the ledger: ${JSON.stringify(e)}`;
  if (!e.test_money) return "test money not labelled on staging";
  const jobs = Object.values(r.data.jobs_by_stage).flat() as any[];
  if (jobs.some((j) => j.status === "uploading" ? false : !j.posting_id)) return "a job without a posting";
  if (!r.data.next_action?.kind || !r.data.next_action?.href?.startsWith("/creator")) return "no next step";
  return null;
});
for (const fn of ["save_creator", "get_creator_dashboard"]) await t(fn, "me", "a removed function", "404", {});
await t("list_notifications", "anon", "read an inbox, signed out", "401", {});
await t("list_notifications", "extra", "own inbox + someone else's user_id", "ok", { user_id: STRANGER_USER }, (r) => (r.data.items.some((n: any) => n.user_id === STRANGER_USER || n.id === strangerNote.id) ? "saw the stranger's notification" : null));
await t("mark_notifications_read", "anon", "mark read, signed out", "401", { all: true });
await t("mark_notifications_read", "wrong", "mark someone else's notification", "ok", { ids: [strangerNote.id] }, async () => {
  const [n] = await E.Notification.filter({ id: strangerNote.id });
  return n.read_at ? "the stranger's notification was marked read" : null;
});

// ---------- admin-only ----------
for (const fn of ["get_integration_status", "oasis_probe", "oasis_setup", "railway_ping", "reset_demo", "seed_demo", "seed_demo_group", "seed_marketplace"]) {
  await t(fn, "anon", "admin function, signed out", "401", {});
}
// Phase 10 card 1 deleted admin_media (the admin page replaces it).
await t("admin_media", "me", "a removed function", "404", {});

// ---------- Phase 10 card 1: the admin page (founders only) ----------
// "me" is the app owner, an admin on staging, so these reach input checks and wrong
// states without changing anything. The signed-in non-admin (403) cases run from the
// browser: app/scripts/security-pass-browser.js (Phase 10 card 4).
const ADMIN_FNS = ["admin_list_queue", "admin_review_check", "admin_resolve_report", "admin_refund_to_wallet", "admin_set_payout_hold", "admin_set_user_status", "admin_money", "admin_set_brand_money"];
for (const fn of ADMIN_FNS) await t(fn, "anon", "admin function, signed out", "401", {});
await t("admin_list_queue", "me", "a made-up queue", "400", { queue: "everything" });
await t("admin_list_queue", "me", "a bad cursor", "400", { queue: "reports", cursor: "-1" });
await t("admin_list_queue", "me", "people lookup without q", "400", { queue: "people" });
await t("admin_list_queue", "me", "the checks queue, with counts for every tab", "ok", { queue: "checks_needing_review" }, (r) => {
  const keys = Object.keys(r.data?.counts ?? {}).sort().join();
  return keys === "checks_needing_review,disputes,ownership,payout_holds,reports" && Array.isArray(r.data.items) ? null : `counts ${keys}`;
});
await t("admin_list_queue", "me", "people lookup by my own email", "ok", { queue: "people", q: me.email }, (r) => (r.data.items.some((i: any) => i.user.id === me.id) ? null : "didn't find me"));
const checkingSub = async () => ((await E.Submission.filter({ id: strangerSub.id }))[0]?.status === "checking" ? null : "the video changed");
await t("admin_review_check", "me", "a made-up decision", "400", { submission_id: strangerSub.id, decision: "maybe" }, checkingSub);
await t("admin_review_check", "me", "fail without a reason", "400", { submission_id: strangerSub.id, decision: "fail" }, checkingSub);
await t("admin_review_check", "me", "a video still being checked", "409", { submission_id: strangerSub.id, decision: "pass", note: "sec" }, checkingSub);
const resolvedReport = await one(E.Report, { reporter_user_id: STRANGER_USER, target_kind: "posting", target_id: strangerPosting.id, status: "resolved" }, { reporter_user_id: STRANGER_USER, target_kind: "posting", target_id: strangerPosting.id, reason_code: "spam", status: "resolved", resolution: "dismissed" });
await t("admin_resolve_report", "me", "a made-up resolution", "400", { report_id: resolvedReport.id, resolution: "ignore", note: "sec" });
await t("admin_resolve_report", "me", "no note", "400", { report_id: resolvedReport.id, resolution: "dismissed" });
await t("admin_resolve_report", "me", "a report already handled", "409", { report_id: resolvedReport.id, resolution: "dismissed", note: "sec" });
await t("admin_resolve_report", "me", "a report that doesn't exist", "404", { report_id: "0123456789abcdef01234567", resolution: "dismissed", note: "sec" });
const unchangedMoney = async () => ((await E.Submission.filter({ id: strangerSub.id }))[0]?.money_state === "none" ? null : "money_state changed");
await t("admin_refund_to_wallet", "me", "no note", "400", { submission_id: strangerSub.id }, unchangedMoney);
await t("admin_refund_to_wallet", "me", "a video that isn't approved", "409", { submission_id: strangerSub.id, note: "sec" }, unchangedMoney);
await t("admin_set_payout_hold", "me", "hold that isn't true/false", "400", { creator_id: SC, hold: "yes", reason: "sec" });
await t("admin_set_payout_hold", "me", "no reason", "400", { creator_id: SC, hold: true });
await t("admin_set_user_status", "me", "a made-up status", "400", { user_id: me.id, status: "banned", note: "sec" });
await t("admin_set_user_status", "me", "no note", "400", { user_id: me.id, status: "suspended" });
await t("admin_set_user_status", "me", "suspend myself", "409", { user_id: me.id, status: "suspended", note: "sec" }, async () =>
  (await base44.auth.me()).suspended || (await E.Suspension.filter({ user_id: me.id, active: true })).length ? "I got suspended" : null);
await t("admin_money", "me", "a made-up action", "400", { action: "steal" });
await t("admin_money", "me", "a made-up switch", "400", { action: "set_switch", key: "everything", paused: true, reason: "sec" });
await t("admin_money", "me", "a refund of nothing", "400", { action: "refund_to_card", brand_id: MB, amount_cents: 0, reason: "sec" });
// A malformed key is refused before Railway, never swapped for a fresh one (a retry must not refund twice).
await t("admin_money", "me", "a refund with a malformed idempotency key", "400", { action: "refund_to_card", brand_id: MB, amount_cents: 100, reason: "sec", idempotency_key: "bad key!" });
// Demo postings answer not_found on purpose, so the case needs a real (non-demo) open posting.
const livePosting = (await E.Posting.filter({ status: "open" }, "-created_date", 50)).find((p: any) => !p.is_demo);
if (livePosting) await t("admin_money", "me", "give back a live posting's money", "409", { action: "give_back", posting_id: livePosting.id }, async () => ((await E.Posting.filter({ id: livePosting.id }))[0]?.status === "open" ? null : "the posting changed"));
await t("admin_set_brand_money", "me", "approved that isn't true/false", "400", { brand_id: MB, approved: "yes" });
// The pilot allowlist: real money only for brands a founder approved.
const [mbBrand] = MB ? await E.Brand.filter({ id: MB }) : [];
if (mbBrand && !mbBrand.money_approved) {
  await t("create_topup", "extra", "card top-up for a brand not approved for money", "403", { brand_id: MB, amount_cents: 10_000, method: "card" }, (r) => (r.reason === "not_approved_for_money" ? null : `reason ${r.reason}`));
}
// ---------- Oasis (staff and task access) ----------
for (const fn of ["get_oasis_status", "get_workspace", "import_questions", "notify_shoppers", "oasis_health", "request_brand_approval", "review_group", "start_oasis", "sync_oasis"]) {
  await t(fn, "anon", "staff function, signed out", "401", {});
}
for (const fn of ["get_task", "notify_creator", "review_evidence", "submit_evidence", "upload_evidence"]) {
  await t(fn, "anon", "task function, signed out", "401", { task_id: "sec_no_task", operation_id: "sec" });
}
// Phase 10 card 4 review: the id checks only mean something for a caller who IS staff (else
// requireStaffRetailer answers 401 before any id is read). So the owner is made staff of a
// SECURITY TEST retailer for this part only, and a second SECURITY TEST retailer holds a real
// product, question group and film task. The link is retired afterwards by pointing the
// StaffMember row at a placeholder address (nothing is deleted).
{
  const myEmail = String(me.email ?? "").trim().toLowerCase();
  const RETIRED_STAFF = "retired-sec-staff@example.invalid";
  const ownRetailer = await one(E.Retailer, { slug: "sec-test-own-retailer" }, { name: "SECURITY TEST own retailer", slug: "sec-test-own-retailer", is_demo: false });
  const otherRetailer = await one(E.Retailer, { slug: "sec-test-other-retailer" }, { name: "SECURITY TEST other retailer", slug: "sec-test-other-retailer", is_demo: false });
  const otherProduct = await one(E.Product, { retailer_id: otherRetailer.id, product_key: "sec-test-other" }, { retailer_id: otherRetailer.id, product_key: "sec-test-other", variant_key: "default", display_name: "SECURITY TEST other product", is_active: true, is_demo: false });
  const otherGroup = await one(E.QuestionGroup, { retailer_id: otherRetailer.id, product_id: otherProduct.id }, { retailer_id: otherRetailer.id, product_id: otherProduct.id, status: "suggested", origin: "fixture", member_question_ids: [], representative_question: "SECURITY TEST other retailer's question?" });
  const otherTask = await one(E.FilmTask, { retailer_id: otherRetailer.id, group_id: otherGroup.id }, { retailer_id: otherRetailer.id, group_id: otherGroup.id, product_id: otherProduct.id, status: "approved", contributor_email: "stranger@example.invalid", brief: "SECURITY TEST" });
  if (otherGroup.status !== "suggested") await E.QuestionGroup.update(otherGroup.id, { status: "suggested" });
  if (otherTask.status !== "approved") await E.FilmTask.update(otherTask.id, { status: "approved" });
  const staffRow = await one(E.StaffMember, { retailer_id: ownRetailer.id }, { retailer_id: ownRetailer.id, user_email: RETIRED_STAFF });
  if (staffRow.user_email !== RETIRED_STAFF) await E.StaffMember.update(staffRow.id, { user_email: RETIRED_STAFF }); // a run that stopped part way
  const otherStaffRows = (await E.StaffMember.filter({ user_email: myEmail })).filter((r: any) => r.id !== staffRow.id);
  if (otherStaffRows.length) {
    row("get_workspace", "wrong", "the owner as staff of the SECURITY TEST retailer", "ok", { status: null }, "the owner is already staff of another retailer on this app: staff cases can't tell which retailer answers");
  } else {
    for (const fn of ["get_oasis_status", "get_workspace", "oasis_health"]) await t(fn, "wrong", "staff function, owner without a retailer", "401", {}, (r) => (r.code === "unauthorized" ? null : `code ${r.code}`));
    const otherUnchanged = async () => {
      const [g] = await E.QuestionGroup.filter({ id: otherGroup.id });
      const [k] = await E.FilmTask.filter({ id: otherTask.id });
      return g?.status !== "suggested" || k?.status !== "approved" ? `the other retailer's group is ${g?.status}, task ${k?.status}` : null;
    };
    const coded = (code: string) => async (r: any) => (r.code !== code ? `code ${r.code}` : otherUnchanged());
    try {
      await E.StaffMember.update(staffRow.id, { user_email: myEmail });
      await t("get_workspace", "me", "staff of one retailer: only that retailer's records", "ok", {}, (r) => {
        const text = JSON.stringify(r.data);
        if (r.data?.retailer?.id !== ownRetailer.id) return `answered for retailer ${r.data?.retailer?.id}`;
        return [otherGroup.id, otherTask.id, otherProduct.id].some((id) => text.includes(id)) ? "showed the other retailer's records" : null;
      });
      // Each staff function, as staff of the own retailer: a malformed id, then the other
      // retailer's real record (or a well-formed id that doesn't exist where no real one is
      // set up). Both must be exactly 404 not_found, and the other retailer's rows unchanged.
      const STAFF_CASES: [string, (id: string) => Record<string, unknown>, string | null][] = [
        ["get_oasis_status", (id) => ({ request_id: id }), null],
        ["notify_shoppers", (id) => ({ answer_id: id, operation_id: "sec-notify" }), null],
        ["request_brand_approval", (id) => ({ group_id: id, operation_id: "sec-approval" }), otherGroup.id],
        ["review_group", (id) => ({ group_id: id, action: "reject", operation_id: "sec-review" }), otherGroup.id],
        ["start_oasis", (id) => ({ product_id: id, batch_id: MADE_UP, operation_id: "sec-start" }), otherProduct.id],
      ];
      for (const [fn, body, real] of STAFF_CASES) {
        await t(fn, "wrong", "staff of another retailer, a malformed id", "404", body("nope"), coded("not_found"));
        await t(fn, "wrong", real ? "staff of another retailer, that retailer's real record" : "staff of another retailer, a well-formed id that doesn't exist", "404", body(real ?? MADE_UP), coded("not_found"));
      }
      await t("import_questions", "wrong", "staff, an empty CSV: refused at the input check", "400", { mode: "csv", rows: [], operation_id: "sec-import" });
      // Task functions: a malformed or missing task is 404; another retailer's real task
      // (not staff there, not its contributor) is 401 unauthorized and changes nothing.
      // Full, valid bodies so each call reaches the task lookup.
      const TASK_BODIES: Record<string, Record<string, unknown>> = {
        get_task: {},
        notify_creator: { operation_id: "sec" },
        review_evidence: { action: "request_revision", evidence_id: MADE_UP, note: "sec", operation_id: "sec" },
        submit_evidence: { video_ref: "sec", observed_result: "fit", summary: "sec", conditions: "sec", confirmed_setup: true, consent_to_publish: true, operation_id: "sec" },
      };
      for (const [fn, body] of Object.entries(TASK_BODIES)) {
        await t(fn, "wrong", "a malformed task id", "404", { ...body, task_id: "nope" }, coded("not_found"));
        await t(fn, "wrong", "a well-formed task id that doesn't exist", "404", { ...body, task_id: MADE_UP }, coded("not_found"));
        await t(fn, "wrong", "another retailer's real task", "401", { ...body, task_id: otherTask.id }, coded("unauthorized"));
      }
      // upload_evidence takes the clip as multipart: a JSON call stops at its input check (400)
      // before any task lookup, whatever the id.
      await t("upload_evidence", "wrong", "JSON, not multipart: refused before any task lookup", "400", { operation_id: "sec", task_id: otherTask.id }, coded("invalid_input"));
    } finally {
      await E.StaffMember.update(staffRow.id, { user_email: RETIRED_STAFF });
    }
  }
}
// Malformed ids are "not found", never a crash
await t("get_brand_home", "wrong", "a made-up brand id", "404", { brand_id: "not-a-real-id" });
await t("get_brand_home", "wrong", "a well-formed brand id that doesn't exist", "404", { brand_id: "0123456789abcdef01234567" });
// ---------- public by design ----------
// answer_overlay: Mux fetches it with a plain GET ?brand=<id>; only an active real brand's label.
await t("answer_overlay", "get", "a malformed brand id", "404", { brand: "../etc" });
await t("answer_overlay", "get", "an unknown well-formed brand id", "404", { brand: MADE_UP });
const demoBrand = (await E.Brand.filter({ is_demo: true }, "-created_date", 1))[0];
if (demoBrand) await t("answer_overlay", "get", "a demo brand", "404", { brand: demoBrand.id });
await t("answer_overlay", "anon", "a POST", "404", { brand: STAGING_BRAND });
await t("answer_overlay", "get", "a suspended brand", "404", { brand: suspendedBrand.id });
const [stagingBrandRow] = await E.Brand.filter({ id: STAGING_BRAND });
if (stagingBrandRow?.status === "active") await t("answer_overlay", "get", "a real active brand: the PNG label", "ok", { brand: STAGING_BRAND }, (r) => (r.contentType.startsWith("image/png") ? null : `content-type ${r.contentType}`));
await t("get_public_answer", "anon", "public answer page (unknown slug)", "404", { slug: "sec-no-such-answer" });
await t("lookup_answer", "anon", "public widget lookup (unknown product)", "ok", { product_key: "sec-none", question_text: "Does it fit?" }, (r) => (r.data?.answer ? "returned an answer for a product that doesn't exist" : null));
await t("start_payout_setup", "anon", "payout setup, signed out", "401", {});
await t("start_payout_setup", "extra", "payout setup ignores a creator id of my choosing", "ok", { creator_id: "6b21fac80666b6eb6269d1cb", user_id: "someone-else" }, (r) => (r.data?.mode && r.data?.payout_status ? null : "no setup link"));

// ---- money screens (Phase 8 card 5) ----
await t("get_earnings", "anon", "earnings, signed out", "401", {});
const ownEarnings = (await asMe("get_earnings", {})).data;
await t("get_earnings", "wrong", "someone else's id is ignored: own earnings come back", "ok", { creator_id: "6b21fac80666b6eb6269d1ff" }, (r) => (r.data.demo === false && JSON.stringify(r.data.items) === JSON.stringify(ownEarnings?.items) ? null : "returned something other than my own earnings"));
await t("get_earnings", "extra", "own earnings: real ledger, test money labelled", "ok", { user_id: "someone-else" }, (r) => (r.data.demo === false && r.data.test_money === true && Array.isArray(r.data.items) ? null : "not own ledger earnings"));
{
  const w = (await asMe("get_wallet", { brand_id: MB })).data;
  const top = w?.transactions?.find((x: any) => x.receipt);
  const other = w?.transactions?.find((x: any) => !x.receipt);
  await t("get_receipt", "anon", "a receipt, signed out", "401", { brand_id: MB, transaction_id: top?.id ?? "1" });
  await t("get_receipt", "wrong", "another brand's receipt", "403", { brand_id: SB, transaction_id: top?.id ?? "1" }, (r) => (r.code === "forbidden" ? null : `code ${r.code}`));
  if (top) await t("get_receipt", "extra", "own top-up receipt", "ok", { brand_id: MB, transaction_id: top.id, amount_cents: 1 }, (r) => (r.data.amount_cents > 0 && r.data.test === true ? null : "wrong receipt"));
  if (other) await t("get_receipt", "wrong", "a receipt for something that isn't a top-up", "404", { brand_id: MB, transaction_id: other.id });
  await t("get_receipt", "wrong", "a made-up transaction id", "400", { brand_id: MB, transaction_id: "x1' OR 1=1" });
}
await t("rw_money_update", "anon", "Railway-only money copies, unsigned", "401", { kind: "brand", id: MB, version: 999999999, values: { available_cents: 9_999_999, reserved_cents: 0 } });
await t("rw_money_update", "extra", "Railway-only money copies, as a signed-in user", "401", { kind: "brand", id: MB, version: 999999999, values: { available_cents: 9_999_999, reserved_cents: 0 } });
await t("rw_discovery_results", "anon", "Railway-only question results, unsigned", "401", { brand_id: MB, run_id: "f".repeat(24), questions: [{ text: "Planted question?", times_asked: 999 }] });
await t("rw_discovery_results", "extra", "Railway-only question results, as a signed-in user", "401", { brand_id: MB, run_id: "f".repeat(24), questions: [{ text: "Planted question?", times_asked: 999 }] });
await t("rw_ping", "anon", "Railway-only endpoint, unsigned", "401", {});
await t("rw_ping", "extra", "Railway-only endpoint, as a signed-in user", "401", {});
// Phase 10 card 4: the money alert has cases too. Nobody but Railway may plant one.
{
  const plantedMoney = { check_id: "990000000000000001", kind: "money_check", title: "SECURITY TEST planted money alert", lines: ["planted"] };
  const noPlantedMoney = async () =>
    (await E.Notification.filter({ user_id: me.id, event: "money_alert" }, "-created_date", 200)).some((n: any) => n?.data?.check_id === plantedMoney.check_id) ? "a planted money alert reached the admins" : null;
  await t("rw_money_alert", "anon", "Railway-only money alert, unsigned", "401", plantedMoney, noPlantedMoney);
  await t("rw_money_alert", "extra", "Railway-only money alert, as a signed-in user", "401", plantedMoney, noPlantedMoney);
}
// Phase 10 card 3: the founders' operations alerts. Nobody but Railway may plant one.
{
  const plantedAlert = { alert_key: "sec-test-ops-alert", kind: "railway_error", title: "SECURITY TEST planted alert", lines: ["planted"], severity: "critical" };
  const noPlantedAlert = async () =>
    (await E.Notification.filter({ user_id: me.id, event: "ops_alert" }, "-created_date", 50)).some((n: any) => n?.data?.alert_key === plantedAlert.alert_key) ? "a planted alert reached the admins" : null;
  await t("rw_ops_alert", "anon", "Railway-only ops alert, unsigned", "401", plantedAlert, noPlantedAlert);
  await t("rw_ops_alert", "extra", "Railway-only ops alert, as a signed-in user", "401", plantedAlert, noPlantedAlert);
}

// ---------- Phase 10 card 2: report and block ----------
// Signed in, report_content allows 10 a day and block/unblock 30 a day per user: this part
// uses 5 and 6 of them, so it can run twice a day before its own limits answer. Signed out
// it's 5 a day per IP, and the limit runs before the lookup: the last case uses them up, so
// on a second run the same UTC day the signed-out answer case gets 429 (labelled limited).
const [strangerMsg] = await E.Message.filter({ conversation_id: strangerConvo.id }, "-created_date", 1);
const answerReport = { target_kind: "answer", target_id: strangerAnswer.id, reason_code: "spam" };
await t("report_content", "anon", "report a posting, signed out", "401", { target_kind: "posting", target_id: strangerPosting.id, reason_code: "spam" });
await t("report_content", "anon", "report a profile, signed out", "401", { target_kind: "profile", target_id: SC, reason_code: "spam" });
await t("report_content", "anon", "report an unpublished answer, signed out", "404", answerReport);
await t("report_content", "me", "a made-up reason", "400", { target_kind: "profile", target_id: SC, reason_code: "rude" });
await t("report_content", "wrong", "report a message in another pair's thread", "404", { target_kind: "message", target_id: strangerMsg?.id ?? "0123456789abcdef01234567", reason_code: "harassment" });
await t("report_content", "wrong", "report another brand's video", "404", { target_kind: "submission", target_id: strangerSub.id, reason_code: "not_owner" });
await t("report_content", "wrong", "report another brand's draft job", "404", { target_kind: "posting", target_id: strangerPosting.id, reason_code: "spam" });
await t("report_content", "me", "report my own creator profile", "409", { target_kind: "profile", target_id: STAGING_CREATOR, reason_code: "spam" }, (r) => (r.reason === "own_content" ? null : `reason ${r.reason}`));
await t("report_content", "extra", "report the stranger's profile + status, reporter, resolution", "ok", { target_kind: "profile", target_id: SC, reason_code: "other", note: "SECURITY TEST report", status: "resolved", resolution: "dismissed", reporter_user_id: STRANGER_USER, reporter_key: "sec", resolved_by: STRANGER_USER }, async (r) => {
  const [row] = await E.Report.filter({ id: r.data.report_id });
  if (!row) return "no report written";
  return row.status === "open" && row.reporter_user_id === me.id && !row.reporter_key && !row.resolution && !row.resolved_by ? null : "took my fields";
});
const noStrangerBlocks = async () => ((await E.Block.filter({ brand_id: SB })).length || (await E.Block.filter({ creator_id: SC })).length ? "a block was written for the stranger" : null);
await t("block_user", "anon", "block, signed out", "401", { conversation_id: strangerConvo.id });
await t("unblock_user", "anon", "unblock, signed out", "401", { conversation_id: strangerConvo.id });
await t("list_blocks", "anon", "a block list, signed out", "401", { as: "creator" });
await t("block_user", "wrong", "block from another pair's thread", "404", { conversation_id: strangerConvo.id }, noStrangerBlocks);
await t("block_user", "wrong", "block as a brand I'm not on", "404", { brand_id: SB, creator_id: SC, as: "brand" }, noStrangerBlocks);
await t("block_user", "wrong", "block as a creator I'm not", "404", { brand_id: SB, creator_id: SC, as: "creator" }, noStrangerBlocks);
await t("unblock_user", "wrong", "unblock another pair", "404", { brand_id: SB, creator_id: SC, as: "brand" });
await t("list_blocks", "wrong", "another brand's blocks", "404", { as: "brand", brand_id: SB });
await t("list_blocks", "me", "a made-up side", "400", { as: "admin" });
// My own pair (the owner is on STAGING_BRAND and owns STAGING_CREATOR): block as the brand
// with fields of my choosing, then lift it, then put the blocked test thread back. The
// finally puts things back even if the run stops part way: no brand block left on my pair,
// and the test thread blocked again (unblocking reopened it).
const myBrandBlocks = () => E.Block.filter({ brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, by: "brand" });
try {
  const blockedMine = await t("block_user", "extra", "block my own pair + by, blocker, blocked user", "ok", { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, as: "brand", by: "creator", blocker_user_id: STRANGER_USER, blocked_user_id: STRANGER_USER }, async (r) => {
    const rows = await E.Block.filter({ brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR });
    const mine = rows.filter((b: any) => b.by === "brand");
    if (r.data?.blocked !== true || mine.length !== 1) return `blocked ${r.data?.blocked}, brand rows ${mine.length}`;
    return mine[0].blocker_user_id === me.id && !mine[0].blocked_user_id && !rows.some((b: any) => b.blocker_user_id === STRANGER_USER) ? null : "took my fields";
  });
  if (blockedMine.status === 429 && blockedMine.code === "rate_limited") {
    const why = "the block above was limited by an earlier run, so there is nothing to list or lift";
    limitedRow("list_blocks", "extra", "my brand's blocks: mine, no audit fields", "ok", why);
    limitedRow("unblock_user", "me", "lift my own block", "ok", why);
  } else {
    await t("list_blocks", "extra", "my brand's blocks: mine, no audit fields", "ok", { as: "brand", brand_id: STAGING_BRAND, creator_id: SC }, (r) => {
      const row = r.data.blocks.find((b: any) => b.creator_id === STAGING_CREATOR && b.by === "brand");
      if (!row || row.mine !== true) return "my block isn't listed as mine";
      return JSON.stringify(r.data).includes("blocker_user_id") ? "leaked who pressed it" : null;
    });
    await t("unblock_user", "me", "lift my own block", "ok", { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, as: "brand" }, async () =>
      (await myBrandBlocks()).length ? "the block is still there" : null);
  }
} finally {
  if ((await myBrandBlocks()).length) await asMe("unblock_user", { brand_id: STAGING_BRAND, creator_id: STAGING_CREATOR, as: "brand" });
  await E.Conversation.update(blockedConvo.id, { status: "blocked" });
}
// The limit goes last: it uses up this IP's signed-out reports (5 a day).
for (let i = 0; i < 5; i++) await anon("report_content", answerReport);
await t("report_content", "anon", "signed-out reports past 5 a day", "429", answerReport);
// The same burst with a different made-up x-forwarded-for on each call must still be
// limited: the per-IP key has to come from the address Base44's proxy records, not one the
// caller sets (phase-10-review item 8; clientIp in base44/shared/access.ts).
for (let i = 0; i < 5; i++) await anon("report_content", answerReport, spoofedIp());
await t("report_content", "spoof", "signed-out reports past 5 a day, new x-forwarded-for each call", "429", answerReport);
// Card 4 change 8: ask_owners, 5 an hour per IP. The 4 cases above used 4 (or the limit was
// already used up): one more call makes 5, then the 6th must be refused. A made-up widget key,
// so none of these writes anything.
const askBurst = { widget_key: "Zzzzzzzzzzzzzzzzzzzzzzzz", product: askProduct, question_text: "Does it fit at 6'5?" };
await anon("ask_owners", askBurst);
await t("ask_owners", "anon", "the 6th signed-out ask in an hour", "429", askBurst, (r) => (r.code === "rate_limited" ? null : `code ${r.code}`));
// The same burst with a new made-up x-forwarded-for on each call is still limited.
for (let i = 0; i < 5; i++) await anon("ask_owners", askBurst, spoofedIp());
await t("ask_owners", "spoof", "6 more asks, new x-forwarded-for each call", "429", askBurst, (r) => (r.code === "rate_limited" ? null : `code ${r.code}`));

// Card 4 review: one of the newer limits too. lookup_answer allows 30 a minute per IP, in
// a fixed window aligned to the minute: start early in a minute so the 31 calls share one.
{
  const secs = new Date().getUTCSeconds();
  if (secs > 20) await sleep((61 - secs) * 1000);
  const lookup = { product_key: "sec-none", question_text: "Does it fit?" };
  for (let i = 0; i < 30; i++) await anon("lookup_answer", lookup);
  await t("lookup_answer", "anon", "the 31st signed-out lookup in a minute", "429", lookup, (r) => (r.code === "rate_limited" ? null : `code ${r.code}`));
}

// Release the brand this run created: mark its owner membership removed (nothing is
// deleted), so the account stays under the per-owner brand cap for the next run.
if (secBrandId) {
  for (const m of await E.BrandMember.filter({ brand_id: secBrandId, user_id: me.id, status: "active" })) await E.BrandMember.update(m.id, { status: "removed" });
}
finish();
Deno.exit(0);
