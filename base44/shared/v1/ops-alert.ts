// Railway → Base44 operations alerts (Phase 10 card 3, docs/build/ops-design.md §3).
// Railway's one alerts path (services/railway/src/alerts.ts) sends each alert it has to
// deliver to rw_ops_alert, signed. Every Creatory admin gets an `ops_alert` notification
// (in the app, and by email once Resend is set), once per alert_key, so Railway can send
// the same alert again after a timeout without telling anyone twice.

// What Railway sends in `kind` today (ops-design §1). Other plain words are kept as they
// come, so a new kind on Railway still reaches the founders.
export const OPS_ALERT_KINDS = [
  "timer_failed",
  "discovery_failed",
  "check_result_failed",
  "money_check_missed",
  "railway_error",
  "loop_stalled",
  "peer_down",
  "base44_function_error",
];
export const OPS_SEVERITIES = ["critical", "warning"];
export const DEFAULT_OPS_LINK = "/admin";

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// An in-app path only (no other sites, no protocol-relative "//host").
export function safeOpsLink(link) {
  const value = text(link, 200);
  return /^\/(?![/\\])[^\s]*$/.test(value) ? value : DEFAULT_OPS_LINK;
}

// Checks Railway's body. Returns { ok: true, data } with the data the notification keeps,
// or { ok: false, field } naming the first field that isn't valid.
export function checkOpsAlert(body) {
  const b = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const alert_key = text(b.alert_key, 300);
  if (!alert_key || !/^[\x20-\x7e]+$/.test(alert_key)) return { ok: false, field: "alert_key" };
  const kind = text(b.kind, 40);
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(kind)) return { ok: false, field: "kind" };
  if (b.severity !== undefined && b.severity !== null && !OPS_SEVERITIES.includes(b.severity)) return { ok: false, field: "severity" };
  if (b.lines !== undefined && b.lines !== null && !Array.isArray(b.lines)) return { ok: false, field: "lines" };
  const data = {
    alert_key,
    kind,
    title: text(b.title, 200),
    lines: (Array.isArray(b.lines) ? b.lines : []).filter((l) => typeof l === "string").slice(0, 13).map((l) => text(l, 300)).filter(Boolean),
    severity: b.severity ?? "warning",
    link: safeOpsLink(b.link),
  };
  return { ok: true, data };
}

// How far back the fallback scan looks when the direct lookup finds nothing.
export const TOLD_SCAN_LIMIT = 200;

// Whether this admin already has an ops_alert notification for this alert_key. First a direct
// lookup on data.alert_key (exact, however many other alerts came since); a row only counts
// if its key really matches, in case a store ignores the nested field and returns any row.
// If that lookup finds nothing or isn't supported, the admin's newest 200 ops_alert rows are
// scanned as well, so a store without nested lookups still dedupes through a storm.
async function alreadyTold(db, user_id, alert_key) {
  const same = (n) => n?.data?.alert_key === alert_key;
  try {
    const direct = await db.Notification.filter({ user_id, event: "ops_alert", "data.alert_key": alert_key }, "-created_date", 5);
    if (Array.isArray(direct) && direct.some(same)) return true;
  } catch {
    // nested lookups not supported: the scan below decides
  }
  const recent = await db.Notification.filter({ user_id, event: "ops_alert" }, "-created_date", TOLD_SCAN_LIMIT);
  return recent.some(same);
}

// The same once-only test for rw_money_alert: whether this admin already has a money_alert
// for this kind and check_id (a check without a kind is the nightly money check). A direct
// lookup on data.check_id first, then the admin's newest 200 money_alert rows, so a replay
// after many newer money alerts still finds it.
export async function moneyAlertTold(db, user_id, check_id, kind) {
  const same = (n) => n?.data?.check_id === check_id && (n.data.kind ?? "money_check") === kind;
  try {
    const direct = await db.Notification.filter({ user_id, event: "money_alert", "data.check_id": check_id }, "-created_date", 20);
    if (Array.isArray(direct) && direct.some(same)) return true;
  } catch {
    // nested lookups not supported: the scan below decides
  }
  const recent = await db.Notification.filter({ user_id, event: "money_alert" }, "-created_date", TOLD_SCAN_LIMIT);
  return recent.some(same);
}

// Tells every admin once per alert_key. `notifyFn(user_id)` sends one notification.
// Returns { admins, told }.
export async function tellAdminsOnce(db, data, notifyFn) {
  const admins = (await db.User.filter({ role: "admin" }, undefined, 50)).filter((u) => u?.id);
  let told = 0;
  for (const admin of admins) {
    if (await alreadyTold(db, admin.id, data.alert_key)) continue;
    await notifyFn(admin.id);
    told++;
  }
  return { admins: admins.length, told };
}
