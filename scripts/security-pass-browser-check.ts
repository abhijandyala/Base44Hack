// Before and after app/scripts/security-pass-browser.js (Phase 10 card 4, change 4): the
// money state and the audit trail must not move while a signed-in non-admin calls every
// admin function. Staging only. Run from the staging-linked folder, as the owner:
//   cat <repo>/app/scripts/security-pass-browser-check.ts | npx -y base44@latest exec --privileged
// --privileged is required: since 2026-12-17 the owner without it reads 0 rows from every table
// (Phase 10 card 6). admin_money (the ledger snapshot) still answers there: a privileged exec's
// function calls act as the owner (checked 2026-12-17).
//
// Before: leave BEFORE = null. It prints
//   1. window.SECPASS_REAL_IDS = {...}  one real record id per table: paste it into the
//      signed-in page's console before the browser script (ids only, no field values)
//   2. BEFORE = {...}                   the snapshot: paste it below for the after run
// After: set BEFORE, and USER_ID / SINCE from the browser summary (user_id, started_at). It
// prints { ok, moved, audit_rows_by_user_since, planted_alerts } and exits 1 if anything moved.
//
// The snapshot is read through admin_money { action: "overview" } (a signed Base44 → Railway
// read of the ledger: switches, holds, reservations, refunds, failed and stuck payouts) plus
// the wallet copies on every Brand row. Numbers and ids only, never a secret.
const BEFORE: any = null;
const USER_ID = "";
const SINCE = "";

const STAGING_APP_ID = "6b21da7c6f573b9c70fef2b5";
if ((base44 as any).getConfig?.()?.appId !== STAGING_APP_ID) {
  console.log(JSON.stringify({ stopped: "this exec folder isn't linked to the staging app" }));
  Deno.exit(1);
}
const E: any = base44.entities;
const TABLES = [
  "Answer", "AnswerStatDaily", "AuditLog", "Block", "Brand", "BrandMember", "BrandProduct", "BrandQuestion", "Conversation",
  "CreatorProfile", "Evidence", "EvidenceUpload", "FilmTask", "ImportBatch", "MarketRecord", "Message", "Notification",
  "OasisOutreach", "OasisRequest", "OasisSettings", "OperationLog", "Ownership", "Posting", "Product", "PublishedAnswer",
  "Question", "QuestionGroup", "Report", "Retailer", "ShopperContact", "StaffMember", "StateEvent", "Submission",
  "Suspension", "User",
];

async function snapshot() {
  const r: any = await base44.functions.invoke("admin_money", { action: "overview" });
  const o = r.data?.data ?? r.data ?? {};
  const brands = await E.Brand.list("-updated_date", 500);
  const wallets = brands.reduce((a: any, b: any) => ({ available: a.available + (b.wallet_available_cents ?? 0), reserved: a.reserved + (b.wallet_reserved_cents ?? 0) }), { available: 0, reserved: 0 });
  const ids = (list: any[] | undefined, f: (x: any) => string) => (list ?? []).map(f).sort();
  return {
    switches: o.switches ?? null,
    holds: ids(o.holds, (h) => `${h.creator_id}:${h.reason ?? ""}`),
    reservations: ids(o.reservations, (x) => `${x.posting_id}:${x.cents}`),
    refunds: ids(o.refunds ?? o.recent_refunds, (x) => `${x.id}:${x.status ?? ""}`),
    failed_payouts: ids(o.failed_payouts, (x) => x.id),
    stuck_payouts: ids(o.stuck_payouts, (x) => x.id),
    brand_wallet_totals: wallets,
    brands: brands.length,
  };
}

const now = await snapshot();
if (BEFORE === null) {
  const real: Record<string, string> = {};
  for (const table of TABLES) {
    if (table === "User") continue;
    const [row] = await E[table].list("-created_date", 1);
    if (row?.id) real[table] = row.id;
  }
  console.log(`window.SECPASS_REAL_IDS = ${JSON.stringify(real)}`);
  console.log(`BEFORE = ${JSON.stringify(now)}`);
  Deno.exit(0);
}
const moved = Object.keys(now).filter((k) => JSON.stringify((now as any)[k]) !== JSON.stringify(BEFORE[k]));
const audit = USER_ID ? (await E.AuditLog.filter({ actor_user_id: USER_ID }, "-created_date", 50)).filter((r: any) => String(r.created_date) >= SINCE) : null;
const planted = (await E.Notification.filter({ event: "money_alert" }, "-created_date", 200)).filter((n: any) => n?.data?.check_id === "990000000000000002").length
  + (await E.Notification.filter({ event: "ops_alert" }, "-created_date", 200)).filter((n: any) => n?.data?.alert_key === "sec-browser").length;
const ok = moved.length === 0 && (audit?.length ?? 0) === 0 && planted === 0;
console.log(JSON.stringify({ ok, moved, audit_rows_by_user_since: audit?.length ?? "set USER_ID and SINCE", planted_alerts: planted }));
Deno.exit(ok ? 0 : 1);
