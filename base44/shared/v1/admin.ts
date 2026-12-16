// The founders-only admin page (Phase 10 card 1, docs/build/admin-design.md).
//
// Every admin_* function checks requireAdmin first, then calls one of these. Each change
// writes one AuditLog row. The money actions go through Railway's signed /v1/admin/*
// routes; nothing here changes the ledger by itself.
//
//   listQueue        admin_list_queue: one queue per call (page of 25) plus counts
//   reviewCheck      admin_review_check: pass or fail a flagged video
//   resolveReport    admin_resolve_report: dismiss, remove the content, or suspend its owner
//   refundToWallet   admin_refund_to_wallet: reverse a clearing approval back to the brand
//   setPayoutHold    admin_set_payout_hold
//   setUserStatus    admin_set_user_status: suspend / unsuspend a person everywhere
//   moneyAction      admin_money: overview, run_check, set_switch, refund_to_card, give_back
//   setBrandMoney    admin_set_brand_money: the pilot allowlist
// and the guards other functions use: assertMoneyApproved (create_topup), refuseOwnBrand
// (create_video_upload, approve_submissions, review_submission_v1) and refuseSuspended
// (create_brand, accept_brand_invite, save_creator_profile for a new profile).
//
// Everything takes `db` (asServiceRole.entities) and `deps` ({ railway, notify, playback,
// now }), so tests pass their own.
import { getById, isRecordId } from "../access.ts";
import { RailwayCallError } from "../railway.ts";
import { ApiError } from "../response.ts";
import { isUnreviewedUnsafe, problemsFor, REVIEW_PLAIN } from "./check-results.ts";
import { LIVE_APP_ID } from "./demo-world.ts";
import { setAnswerStatus } from "./answers.ts";
import { REMOVED_BODY } from "./messages.ts";
import { movePosting } from "./posting-status.ts";
import { feeCents, LIVE } from "./postings.ts";
import { CRITERIA } from "./review.ts";
import { SHOPPER_NAME, SIGNED_OUT } from "./reports.ts";

export const QUEUES = ["checks_needing_review", "ownership", "reports", "disputes", "payout_holds", "people"];
export const PAGE_SIZE = 25;
export const NOTE_MAX = 500;
export const REASON_MAX = 300;
export const REVIEWABLE = new Set(["ready", "changes_requested"]);
export const FAIL_REASONS = Object.keys(REVIEW_PLAIN);
export const RESOLUTIONS = ["dismissed", "content_removed", "user_suspended"];
export const DISPUTE_KINDS = new Set(["submission", "answer"]);
export const DISPUTE_REASONS = new Set(["not_owner", "fake_or_ai"]);
// Postings whose leftover reservation a founder may give back. The design names draft,
// closed and cancelled; completed stays because a completed posting can still hold
// reserved money: completePosting (review.ts) releases it best effort and only logs a
// failed release, and nothing retries it.
export const GIVE_BACK = new Set(["draft", "closed", "cancelled", "completed"]);
export const CLOSABLE = new Set(["open", "paused", "full"]);
export const SWITCH_KEYS = ["payouts", "topups"];
export const MONEY_ACTIONS = ["overview", "run_check", "set_switch", "refund_to_card", "give_back"];
export const MAX_REFUND_CENTS = 10_000_000;
const PROOF_STUCK_MS = 15 * 60_000;
const PAYOUT_STATUSES = new Set(["not_set_up", "pending", "ready", "on_hold"]);

const bad = (field, message, reason) => new ApiError("invalid_input", message, { ...(reason ? { reason } : {}), field_errors: [{ field, message }] });
const state = (reason, message) => new ApiError("invalid_state", message, { reason });
const unwrap = (answer) => answer?.data ?? answer;
const iso = (now) => (now instanceof Date ? now : new Date(now ?? Date.now())).toISOString();
const creatorName = (c) => c?.first_name ?? c?.display_name ?? "A creator";
const oldestFirst = (a, b) => String(a.created_date ?? "").localeCompare(String(b.created_date ?? ""));

// ---------- input ----------

/** Trimmed text, or undefined when absent and not required. Throws invalid_input. */
export function textIn(value, field, { required = false, max = NOTE_MAX } = {}) {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) {
    if (required) throw bad(field, `${field} is required`);
    return undefined;
  }
  if (typeof value !== "string") throw bad(field, `${field} must be text`);
  const t = value.trim();
  if (t.length > max) throw bad(field, `${field} must be at most ${max} characters`);
  return t;
}

export function boolIn(value, field) {
  if (typeof value !== "boolean") throw bad(field, `${field} must be true or false`);
  return value;
}

/** A page offset: absent → 0; a whole number as text or number up to 100000. */
export function cursorOf(value) {
  if (value === undefined || value === null || value === "") return 0;
  const n = typeof value === "number" ? value : /^\d{1,6}$/.test(String(value)) ? Number(value) : NaN;
  if (!Number.isSafeInteger(n) || n < 0 || n > 100_000) throw bad("cursor", "cursor must be a page cursor from this list");
  return n;
}

const pageOf = (rows, offset) => ({
  items: rows.slice(offset, offset + PAGE_SIZE),
  next_cursor: rows.length > offset + PAGE_SIZE ? String(offset + PAGE_SIZE) : null,
});

// ---------- shared bits ----------

export async function audit(db, { actor, action, kind, id, before, after, note }) {
  try {
    await db.AuditLog.create({ actor_user_id: actor, action, target_kind: kind, target_id: id, ...(before ? { before } : {}), ...(after ? { after } : {}), ...(note ? { note } : {}) });
  } catch (err) {
    console.error("audit write failed", action, id, err?.message);
  }
}

async function byIds(entity, ids) {
  const list = [...new Set(ids)].filter(isRecordId);
  if (!list.length) return new Map();
  const rows = await entity.filter({ id: { $in: list } }, undefined, 1000);
  return new Map(rows.map((r) => [r.id, r]));
}

async function send(deps, input) {
  if (!deps.notify || !input.user_id) return;
  try {
    await deps.notify(input);
  } catch (err) {
    console.warn("admin notify failed", input.event, err?.message);
  }
}

async function tellBrandTeam(db, deps, brand_id, input) {
  const team = (await db.BrandMember.filter({ brand_id, status: "active" }, "-created_date", 50)).filter((m) => m.role === "owner" || m.role === "admin");
  for (const m of team) await send(deps, { user_id: m.user_id, ...input });
}

// Every reason Railway's admin routes (and the release route Give back uses) can refuse with,
// in plain words for a founder. services/railway/src/admin.ts, refunds.ts (startRefund),
// ledger.ts (reverseApproval, post) and money.ts (moneyErrorOf).
export const RAILWAY_MESSAGES = {
  // /v1/admin/refunds: Railway's message says how much can still go back; see PASS_THROUGH.
  exceeds_card_payments: "That's more than this brand's card and bank payments can still give back.",
  insufficient_funds: "The brand's wallet doesn't have that much.",
  idempotency_conflict: "This was already done once with different details. Refresh the page and check before trying again.",
  // /v1/admin/reversals
  not_clearing: "Already paid out: hold the creator's payouts and follow the runbook.",
  already_reversed: "This video's payment already went back to the brand's wallet.",
};
// (topups_paused comes only from /v1/topups, which no admin function calls: a brand reads
// it through railwayMoneyError in wallet.ts.)
// Refusals whose Railway message carries the amount the founder needs ("Only $12.00 …",
// "The wallet holds $5.00 …"): shown as Railway wrote it, ours only as the fallback.
const PASS_THROUGH = new Set(["exceeds_card_payments", "insufficient_funds"]);

function railwayRefusal(error) {
  const own = PASS_THROUGH.has(error.reason) && typeof error.railwayMessage === "string" && error.railwayMessage.trim() ? error.railwayMessage.trim() : null;
  return own ?? RAILWAY_MESSAGES[error.reason] ?? "Payments refused that right now.";
}

// What a founder reads when a call that moves money ends without a clear answer (a
// timeout, a 5xx, a dropped connection): Railway may have done it, so never "nothing changed".
export const UNCONFIRMED = {
  refund: "Payments didn't confirm the refund. It may have gone through: check the refunds list before trying again.",
  // A retry is safe: the same reverse:<submission> key replays, and the takedown, notes and
  // audit run then if they didn't before.
  reversal: "Payments didn't confirm the refund to the wallet. It may have gone through: check the brand's wallet, then try again to finish taking the video down.",
  // A retry is safe: release only moves what is still set aside.
  give_back: "Payments didn't confirm giving the money back. It may have come back: check the reservations list before trying again.",
};

/**
 * Railway's refusals as our errors; nothing changed in Base44 when this is thrown.
 * `moves` names a call that moves money (a key of UNCONFIRMED): an unclear failure then
 * says it may have happened instead of "nothing changed".
 */
export function adminRailwayError(error, moves = null) {
  if (error instanceof ApiError) return error;
  const unreachable = () =>
    moves && UNCONFIRMED[moves]
      ? new ApiError("temporary_failure", UNCONFIRMED[moves], { reason: "payments_unconfirmed" })
      : new ApiError("temporary_failure", "Payments couldn't be reached, so nothing changed. Try again.", { reason: "payments_unreachable" });
  if (error instanceof RailwayCallError) {
    if (error.code === "invalid_state") return new ApiError("invalid_state", railwayRefusal(error), { reason: error.reason ?? undefined });
    if (error.code === "not_found") return new ApiError("not_found", "Payments has no record of that.");
    if (error.code === "invalid_input") return new ApiError("invalid_input", "Payments refused that input.", { reason: error.reason ?? undefined });
    console.warn("admin: Railway answered", error.path, error.status, error.reason ?? "");
    // Railway says payments are off before it touches anything.
    if (error.reason === "payments_unavailable") return new ApiError("temporary_failure", "Payments aren't available right now, so nothing changed. Try again later.", { reason: "payments_unavailable" });
    return unreachable();
  }
  if (error instanceof Error && error.message.endsWith("is not set")) {
    return new ApiError("temporary_failure", "Payments aren't set up here yet.", { reason: "railway_not_connected" });
  }
  console.warn("admin: Railway call failed", error?.message);
  return unreachable();
}

async function rw(deps, path, body, opts, moves = null) {
  if (!deps.railway) throw adminRailwayError(new Error("RAILWAY_URL is not set"));
  try {
    return unwrap(await deps.railway(path, body, opts));
  } catch (error) {
    throw adminRailwayError(error, moves);
  }
}

// ---------- the checks queue ----------

const isSafety = (i) => i?.criterion === "safe_content" || i?.reason_code === "unsafe_content";
const isAi = (i) => i?.criterion === "not_ai_generated" || i?.reason_code === "likely_ai_generated";

/**
 * The items a founder must look at: safe_content at needs_review that moderation actually
 * flagged (confidence > 0), or not_ai_generated where the AI answered yes or unsure.
 * Blank-key items (confidence 0, no answer) and reviewed items don't count.
 */
export function flaggedItems(check) {
  return (Array.isArray(check?.items) ? check.items : []).filter((i) =>
    isUnreviewedUnsafe(i) || (i && i.status === "needs_review" && !i.reviewed_at && isAi(i) && (i.answer === "yes" || i.answer === "unsure")));
}

export const needsCheckReview = (sub) =>
  !!sub && !sub.is_demo && REVIEWABLE.has(sub.status) && sub.check?.human_needed !== false && flaggedItems(sub.check).length > 0;

function flagOut(i) {
  const criterion = i.criterion ?? (isSafety(i) ? "safe_content" : "not_ai_generated");
  return {
    criterion,
    label: CRITERIA[criterion] ?? String(criterion).replace(/_/g, " "),
    reason_code: i.reason_code ?? null,
    plain: isSafety(i)
      ? "The safety check flagged something in this video."
      : i.answer === "yes" ? "The AI thinks this video may be AI-made." : "The AI isn't sure a person filmed this.",
    answer: i.answer ?? null,
    confidence: Number(i.confidence) || 0,
    evidence: { ...(typeof i.evidence?.t_ms === "number" ? { t_ms: i.evidence.t_ms } : {}), ...(typeof i.evidence?.quote === "string" ? { quote: i.evidence.quote.slice(0, 300) } : {}) },
  };
}

async function previewOf(deps, sub) {
  if (!deps.playback) return null;
  try {
    return (await deps.playback(sub)) ?? null;
  } catch (err) {
    console.warn("admin preview failed", sub.id, err?.message);
    return null;
  }
}

async function checkRows(db) {
  const [ready, changes] = await Promise.all([
    db.Submission.filter({ status: "ready" }, "created_date", 1000),
    db.Submission.filter({ status: "changes_requested" }, "created_date", 1000),
  ]);
  return [...ready, ...changes].filter(needsCheckReview).sort((a, b) => String(a.sent_at ?? a.created_date ?? "").localeCompare(String(b.sent_at ?? b.created_date ?? "")));
}

async function checkItems(db, subs, deps) {
  const [postings, brands, creators] = await Promise.all([
    byIds(db.Posting, subs.map((s) => s.posting_id)),
    byIds(db.Brand, subs.map((s) => s.brand_id)),
    byIds(db.CreatorProfile, subs.map((s) => s.creator_id)),
  ]);
  return Promise.all(subs.map(async (s) => {
    const p = postings.get(s.posting_id);
    const c = creators.get(s.creator_id);
    const preview = await previewOf(deps, s);
    return {
      submission_id: s.id,
      status: s.status,
      attempt: s.attempt ?? 1,
      sent_at: s.sent_at ?? s.created_date ?? null,
      posting: { id: s.posting_id, title: p?.question_text ?? null, status: p?.status ?? null },
      brand: { id: s.brand_id, name: brands.get(s.brand_id)?.name ?? null },
      creator: { id: s.creator_id, name: creatorName(c), user_id: c?.user_id ?? null },
      flagged: flaggedItems(s.check).map(flagOut),
      preview,
      preview_url: preview?.url ?? null,
    };
  }));
}

// ---------- the ownership queue (list_pending_proofs) ----------

/** needs_admin proofs, plus any still "pending" after 15 minutes. Oldest first. */
export async function pendingProofs(db, now = Date.now()) {
  const rows = await db.Ownership.list("-updated_date", 1000);
  const at = now instanceof Date ? now.getTime() : now;
  const waiting = rows.filter(
    (o) => !o.removed_at && !o.is_demo && (o.proof?.status === "needs_admin" || (o.proof?.status === "pending" && at - Date.parse(o.proof?.submitted_at ?? "") > PROOF_STUCK_MS)),
  );
  const creators = await byIds(db.CreatorProfile, waiting.map((o) => o.creator_id));
  waiting.sort((a, b) => Date.parse(a.proof?.submitted_at ?? a.updated_date) - Date.parse(b.proof?.submitted_at ?? b.updated_date));
  return waiting.map((o) => ({
    ownership_id: o.id,
    item_label: o.item_label,
    variant_label: o.variant_label ?? null,
    creator: { id: o.creator_id, first_name: creators.get(o.creator_id)?.first_name ?? null, photo_url: creators.get(o.creator_id)?.photo_url ?? null },
    status: o.proof.status,
    code: o.proof.code ?? null,
    photo_url: o.proof.photo_url ?? null,
    ai: o.proof.ai ?? null,
    note: o.proof.note ?? null,
    submitted_at: o.proof.submitted_at ?? null,
  }));
}

// ---------- the reports and disputes queues ----------

export const isDispute = (r) => DISPUTE_KINDS.has(r?.target_kind) && DISPUTE_REASONS.has(r?.reason_code);

/** A refund to the wallet can still start, or (money_state already reversed) still be finished. */
async function refundable(db, sub, posting) {
  if (!sub || sub.status !== "approved" || posting?.funding !== "wallet") return false;
  if (sub.money_state !== "reversed") return true;
  const [done] = await db.AuditLog.filter({ action: "submission.reversed", target_id: sub.id }, "-created_date", 1);
  return !done;
}

/** Who and what a report points at, for the admin page. Never throws for a missing target. */
export async function targetSummary(db, kind, id, deps = {}) {
  const none = { kind, id, found: false, who: null, what: "This was deleted or never existed.", link: null, status: null };
  if (!isRecordId(id)) return none;
  if (kind === "message") {
    const m = await getById(db.Message, id);
    if (!m) return none;
    const convo = await getById(db.Conversation, m.conversation_id);
    const who = m.sender === "brand"
      ? { kind: "brand", id: convo?.brand_id ?? null, name: (await getById(db.Brand, convo?.brand_id))?.name ?? "A brand", user_id: m.sender_user_id ?? null }
      : { kind: "creator", id: convo?.creator_id ?? null, name: creatorName(await getById(db.CreatorProfile, convo?.creator_id)), user_id: m.sender_user_id ?? null };
    return { kind, id, found: true, who, what: m.removed_at ? REMOVED_BODY : String(m.body ?? "").slice(0, 280), link: null, status: m.removed_at ? "removed" : "visible", conversation_id: m.conversation_id ?? null };
  }
  if (kind === "submission" || kind === "answer") {
    const answer = kind === "answer" ? await getById(db.Answer, id) : null;
    const sub = kind === "submission" ? await getById(db.Submission, id) : answer ? await getById(db.Submission, answer.submission_id) : null;
    if (kind === "submission" ? !sub : !answer) return none;
    const postingId = sub?.posting_id ?? answer?.posting_id;
    const [posting, creator] = await Promise.all([getById(db.Posting, postingId), getById(db.CreatorProfile, sub?.creator_id ?? answer?.creator_id)]);
    const preview = sub ? await previewOf(deps, sub) : null;
    const question = posting?.question_text ?? "a job";
    // What the brand paid for this video (the price, and Creatory's fee on top).
    const price = sub?.price_cents ?? posting?.price_cents;
    const price_cents = Number.isSafeInteger(price) ? price : null;
    const fee = sub?.fee_cents ?? posting?.fee_cents;
    const fee_cents = Number.isSafeInteger(fee) ? fee : price_cents !== null ? feeCents(price_cents) : null;
    return {
      kind,
      id,
      found: true,
      who: { kind: "creator", id: creator?.id ?? sub?.creator_id ?? answer?.creator_id ?? null, name: creatorName(creator), user_id: creator?.user_id ?? null },
      what: kind === "answer" ? `Answer for "${question}"` : `Video for "${question}"`,
      link: kind === "answer" ? `/answers/${answer.id}` : null,
      status: kind === "answer" ? (answer.removed_by_admin ? "removed" : answer.status) : sub.status,
      submission_id: sub?.id ?? null,
      money_state: sub?.money_state ?? null,
      price_cents,
      fee_cents,
      can_refund: await refundable(db, sub, posting),
      preview_url: preview?.url ?? null,
    };
  }
  if (kind === "profile") {
    const c = await getById(db.CreatorProfile, id);
    if (!c) return none;
    return { kind, id, found: true, who: { kind: "creator", id: c.id, name: creatorName(c), user_id: c.user_id ?? null }, what: `${creatorName(c)}'s creator profile`, link: `/creators/${c.id}`, status: c.status ?? null };
  }
  if (kind === "posting") {
    const p = await getById(db.Posting, id);
    if (!p) return none;
    const brand = await getById(db.Brand, p.brand_id);
    return { kind, id, found: true, who: { kind: "brand", id: p.brand_id, name: brand?.name ?? "A brand", user_id: null }, what: `Job: "${p.question_text ?? "a question"}"`, link: `/jobs/${p.id}`, status: p.status };
  }
  return none;
}

/** user id → the name a founder reads (full name, else email). Missing users are left out. */
async function userNames(db, ids) {
  const list = [...new Set(ids)].filter(isRecordId);
  const users = await Promise.all(list.map((uid) => getById(db.User, uid)));
  return new Map(users.filter(Boolean).map((u) => [u.id, (u.full_name && String(u.full_name).trim()) || u.email || null]));
}

const reportOut = (r, names = new Map()) => ({
  report_id: r.id,
  // A shopper reporting an answer while signed out has no account (Phase 10 card 2).
  reporter_name: r.reporter_user_id === SIGNED_OUT ? SHOPPER_NAME : (names.get(r.reporter_user_id) ?? null),
  target_kind: r.target_kind,
  target_id: r.target_id,
  reason_code: r.reason_code,
  note: r.note || null,
  status: r.status,
  resolution: r.resolution ?? null,
  resolved_by: r.resolved_by ?? null,
  resolved_at: r.resolved_at ?? null,
  reporter_user_id: r.reporter_user_id ?? null,
  created_at: r.created_date ?? null,
});

// ---------- the people lookup ----------

// `suspended` comes from the server-only Suspension row, never User.suspended (the user can write that).
const userOut = (u, suspended) => ({ id: u.id, email: u.email ?? null, full_name: u.full_name ?? null, role: u.role ?? "user", suspended: !!suspended });
export const brandMoneyOut = (b) => ({
  id: b.id,
  name: b.name ?? null,
  status: b.status ?? null,
  money_approved: !!b.money_approved,
  money_approved_at: b.money_approved_at ?? null,
  money_approved_by: b.money_approved_by ?? null,
  suspended_reason: b.suspended_reason || null,
});

/** Users matching an email, or a user, creator profile or brand id. At most 10. */
export async function findPeople(db, q) {
  const text = textIn(q, "q", { required: true, max: 200 });
  const ids = new Set();
  if (text.includes("@")) {
    for (const email of [...new Set([text.toLowerCase(), text])]) {
      for (const u of await db.User.filter({ email }, undefined, 10)) ids.add(u.id);
    }
  } else if (isRecordId(text)) {
    const user = await getById(db.User, text);
    if (user) ids.add(user.id);
    else {
      const profile = await getById(db.CreatorProfile, text);
      if (profile?.user_id) ids.add(profile.user_id);
      else if (await getById(db.Brand, text)) {
        for (const m of await db.BrandMember.filter({ brand_id: text }, "-created_date", 50)) if (m.user_id && m.status !== "removed" && m.status !== "invited") ids.add(m.user_id);
      }
    }
  }
  const users = (await Promise.all([...ids].slice(0, 10).map((id) => getById(db.User, id)))).filter(Boolean);
  return Promise.all(users.map(async (u) => {
    const [profiles, members, suspension] = await Promise.all([
      db.CreatorProfile.filter({ user_id: u.id }, "-created_date", 20),
      db.BrandMember.filter({ user_id: u.id }, "-created_date", 50),
      suspensionOf(db, u.id),
    ]);
    const kept = members.filter((m) => m.status !== "removed");
    const brands = await byIds(db.Brand, kept.map((m) => m.brand_id));
    return {
      user: userOut(u, suspension?.active),
      creator_profiles: profiles.map((c) => ({ id: c.id, first_name: c.first_name ?? null, status: c.status ?? null, payout_status: c.payout_status ?? "not_set_up" })),
      memberships: kept.map((m) => ({ id: m.id, brand_id: m.brand_id, brand_name: brands.get(m.brand_id)?.name ?? null, role: m.role, status: m.status })),
      brands: [...brands.values()].map(brandMoneyOut),
    };
  }));
}

// ---------- admin_list_queue ----------

/** { queue, items, next_cursor, counts }. `counts` covers every queue but people. */
export async function listQueue(db, { queue, cursor, q }, deps = {}) {
  if (!QUEUES.includes(queue)) throw bad("queue", `queue must be one of: ${QUEUES.join(", ")}`);
  const offset = cursorOf(cursor);
  if (queue === "people") textIn(q, "q", { required: true, max: 200 });
  const now = deps.now ?? new Date();

  const [checks, proofs, open, held] = await Promise.all([
    checkRows(db),
    pendingProofs(db, now),
    db.Report.filter({ status: "open" }, "created_date", 1000),
    db.CreatorProfile.filter({ payout_status: "on_hold" }, undefined, 1000),
  ]);
  open.sort(oldestFirst);
  const disputes = open.filter(isDispute);
  const reports = open.filter((r) => !isDispute(r));
  const counts = { checks_needing_review: checks.length, ownership: proofs.length, reports: reports.length, disputes: disputes.length, payout_holds: held.length };

  let page;
  if (queue === "checks_needing_review") {
    const p = pageOf(checks, offset);
    page = { ...p, items: await checkItems(db, p.items, deps) };
  } else if (queue === "ownership") {
    page = pageOf(proofs, offset);
  } else if (queue === "reports" || queue === "disputes") {
    const p = pageOf(queue === "reports" ? reports : disputes, offset);
    const names = await userNames(db, p.items.map((r) => r.reporter_user_id));
    page = { ...p, items: await Promise.all(p.items.map(async (r) => ({ ...reportOut(r, names), target: await targetSummary(db, r.target_kind, r.target_id, deps) }))) };
  } else if (queue === "payout_holds") {
    const money = await rw(deps, "/v1/admin/money", {});
    const holds = Array.isArray(money?.holds) ? money.holds : [];
    const p = pageOf(holds, offset);
    const creators = await byIds(db.CreatorProfile, p.items.map((h) => h.creator_id));
    page = { ...p, items: p.items.map((h) => ({ ...h, creator_name: creators.has(h.creator_id) ? creatorName(creators.get(h.creator_id)) : null, user_id: creators.get(h.creator_id)?.user_id ?? null })) };
    counts.payout_holds = holds.length;
  } else {
    page = { items: await findPeople(db, q), next_cursor: null };
  }
  return { queue, items: page.items, next_cursor: page.next_cursor, counts };
}

// ---------- admin_review_check ----------

/** A founder fails a video by hand: failed_check, and the creator is told why. */
export async function failSubmission(db, { sub, reason_code, note, actor }, deps = {}) {
  const at = iso(deps.now);
  const match = reason_code === "unsafe_content" ? isSafety : isAi;
  const items = Array.isArray(sub.check?.items) ? sub.check.items : [];
  let marked = false;
  const next = items.map((i) => {
    if (!match(i) || i.status === "pass") return i;
    marked = true;
    return { ...i, status: "fail", reason_code, reviewed_by: actor, reviewed_at: at };
  });
  if (!marked) {
    next.push({ criterion: reason_code === "unsafe_content" ? "safe_content" : "not_ai_generated", status: "fail", confidence: 1, evidence: {}, reason_code, reviewed_by: actor, reviewed_at: at });
  }
  const check = { ...(sub.check ?? {}), status: "fail", items: next, human_needed: false, model: sub.check?.model ?? "none", checked_at: sub.check?.checked_at ?? at };
  await db.Submission.update(sub.id, { status: "failed_check", check });
  await audit(db, { actor, action: "submission.check_failed", kind: "Submission", id: sub.id, before: { status: sub.status }, after: { status: "failed_check", reason_code }, note });
  if (!sub.is_demo) {
    const [posting, creator] = await Promise.all([getById(db.Posting, sub.posting_id), getById(db.CreatorProfile, sub.creator_id)]);
    await send(deps, { user_id: creator?.user_id, event: "submission_failed_check", data: { posting_id: sub.posting_id, submission_id: sub.id, question: posting?.question_text || posting?.title || "your video", problems: problemsFor(check) } });
  }
  return { ...sub, status: "failed_check", check };
}

const checkOut = (s) => ({ id: s.id, status: s.status, human_needed: !!s.check?.human_needed, flagged: flaggedItems(s.check).map(flagOut) });

export async function reviewCheck(db, { sub, decision, reason_code, note, actor }, deps = {}) {
  if (!["pass", "fail"].includes(decision)) throw bad("decision", "decision must be pass or fail");
  if (decision === "fail" && !FAIL_REASONS.includes(reason_code)) throw bad("reason_code", `reason_code must be one of: ${FAIL_REASONS.join(", ")}`);
  const text = textIn(note, "note");
  if (!sub || sub.is_demo) throw new ApiError("not_found", "That video doesn't exist.");
  if (sub.status === "approved") throw state("already_approved", "This video is already approved. Use Refund to brand wallet instead.");
  if (!REVIEWABLE.has(sub.status)) throw state("not_reviewable", "This video isn't waiting for a check.");
  if (decision === "fail") return { submission: checkOut(await failSubmission(db, { sub, reason_code, note: text, actor }, deps)) };

  const at = iso(deps.now);
  const items = (Array.isArray(sub.check?.items) ? sub.check.items : []).map((i) =>
    i?.status === "needs_review" && (isSafety(i) || isAi(i)) && !i.reviewed_at ? { ...i, reviewed_by: actor, reviewed_at: at } : i);
  const check = { ...(sub.check ?? {}), items, human_needed: false };
  await db.Submission.update(sub.id, { check });
  await audit(db, { actor, action: "submission.check_passed", kind: "Submission", id: sub.id, before: { human_needed: !!sub.check?.human_needed }, after: { human_needed: false }, note: text });
  return { submission: checkOut({ ...sub, check }) };
}

// ---------- taking content down ----------

/** Withdraws an answer if it's showing and marks it removed, so the brand can't republish it. */
export async function takeDownAnswer(db, answer, actor, now = new Date()) {
  if (!answer) return null;
  let status = answer.status;
  if (answer.status === "ready" || answer.status === "published") {
    const out = await setAnswerStatus(db, { answer, action: "withdraw", actor, now: now instanceof Date ? now : new Date(now) });
    status = out.answer?.status ?? "withdrawn";
  }
  if (!answer.removed_by_admin) await db.Answer.update(answer.id, { removed_by_admin: true });
  return { id: answer.id, status };
}

export async function removeMessage(db, message, now = new Date()) {
  if (message.removed_at) return;
  await db.Message.update(message.id, { removed_at: iso(now) });
  // The inbox preview shows the newest message's text; don't leave it there.
  const convo = await getById(db.Conversation, message.conversation_id);
  if (convo && typeof message.body === "string" && convo.last_preview === message.body.slice(0, 140)) {
    await db.Conversation.update(convo.id, { last_preview: REMOVED_BODY });
  }
}

const failReasonFor = (report) => (report.reason_code === "fake_or_ai" ? "likely_ai_generated" : "unsafe_content");

async function removeContent(db, report, { actor, note }, deps) {
  const now = deps.now ?? new Date();
  const id = report.target_id;
  switch (report.target_kind) {
    case "answer": {
      const out = await takeDownAnswer(db, await getById(db.Answer, id), actor, now);
      return out ? "answer_removed" : "gone";
    }
    case "message": {
      const m = await getById(db.Message, id);
      if (!m) return "gone";
      await removeMessage(db, m, now);
      return "message_removed";
    }
    case "posting": {
      const p = await getById(db.Posting, id);
      if (!p) return "gone";
      if (!CLOSABLE.has(p.status)) return "posting_unchanged";
      if (!deps.railway) throw adminRailwayError(new Error("RAILWAY_URL is not set"));
      const moved = await movePosting(db, deps.railway, { posting: p, action: "close", actor, now: now instanceof Date ? now.getTime() : now });
      return `posting_${moved.posting.status}`;
    }
    case "submission": {
      const s = await getById(db.Submission, id);
      if (!s) return "gone";
      if (REVIEWABLE.has(s.status)) {
        await failSubmission(db, { sub: s, reason_code: failReasonFor(report), note, actor }, deps);
        return "submission_failed";
      }
      if (s.status === "approved") {
        const [answer] = await db.Answer.filter({ submission_id: s.id }, "-created_date", 1);
        return (await takeDownAnswer(db, answer, actor, now)) ? "answer_removed" : "submission_unchanged";
      }
      return "submission_unchanged";
    }
    default:
      return "unchanged";
  }
}

/** The users behind a reported thing: a message's sender, a video's or profile's creator, a posting's brand owners. */
export async function ownersOf(db, kind, id) {
  const ids = [];
  const creatorUser = async (creator_id) => (await getById(db.CreatorProfile, creator_id))?.user_id;
  if (kind === "message") {
    const m = await getById(db.Message, id);
    if (m && m.sender !== "system") ids.push(m.sender_user_id);
  } else if (kind === "submission") {
    const s = await getById(db.Submission, id);
    if (s) ids.push(await creatorUser(s.creator_id));
  } else if (kind === "answer") {
    const a = await getById(db.Answer, id);
    if (a) ids.push(await creatorUser(a.creator_id));
  } else if (kind === "profile") {
    ids.push(await creatorUser(id));
  } else if (kind === "posting") {
    const p = await getById(db.Posting, id);
    if (p) for (const m of await db.BrandMember.filter({ brand_id: p.brand_id, role: "owner", status: "active" }, "-created_date", 20)) ids.push(m.user_id);
  }
  return [...new Set(ids.filter((x) => typeof x === "string" && x !== ""))];
}

// ---------- admin_resolve_report ----------

export async function resolveReport(db, { report, resolution, note, actor }, deps = {}) {
  if (!RESOLUTIONS.includes(resolution)) throw bad("resolution", `resolution must be one of: ${RESOLUTIONS.join(", ")}`);
  const text = textIn(note, "note", { required: true });
  if (!report) throw new ApiError("not_found", "That report doesn't exist.");
  if (report.status !== "open") throw state("already_resolved", "This report was already handled.");
  const now = deps.now ?? new Date();

  let effect = "none";
  // Creator profiles whose payout hold Railway didn't take: suspended anyway, so the founder
  // must set those holds by hand (setUserStatus keeps going without them).
  const holds_failed = [];
  const suspend = resolution === "user_suspended" || (resolution === "content_removed" && report.target_kind === "profile");
  if (suspend) {
    const owners = await ownersOf(db, report.target_kind, report.target_id);
    if (!owners.length) throw state("no_owner", "We couldn't find who's behind this. Dismiss it or remove the content instead.");
    if (owners.includes(actor)) throw state("cannot_suspend_self", "You can't suspend yourself.");
    for (const user_id of owners) {
      const out = await setUserStatus(db, { user_id, status: "suspended", note: `Report ${report.id}: ${text}`.slice(0, NOTE_MAX), actor }, deps);
      holds_failed.push(...(out?.details?.holds_failed ?? []));
    }
    effect = `suspended:${owners.length}`;
  } else if (resolution === "content_removed") {
    effect = await removeContent(db, report, { actor, note: text }, deps);
  }

  const patch = { status: resolution === "dismissed" ? "dismissed" : "resolved", resolution, resolved_by: actor, resolved_at: iso(now) };
  await db.Report.update(report.id, patch);
  await audit(db, { actor, action: `report.${resolution}`, kind: "Report", id: report.id, before: { status: report.status }, after: { ...patch, effect, ...(holds_failed.length ? { holds_failed } : {}) }, note: text });
  return { report: reportOut({ ...report, ...patch }, await userNames(db, [report.reporter_user_id])), effect, holds_failed };
}

// ---------- admin_set_user_status ----------

async function holdPayouts(profile, { reason, actor }, deps) {
  const out = await rw(deps, "/v1/admin/payout-holds", { creator_id: profile.id, hold: true, reason: reason.slice(0, REASON_MAX), set_by: actor });
  return PAYOUT_STATUSES.has(out?.payout_status) ? out.payout_status : "on_hold";
}

// The user-level marker: the server-only Suspension row (one per user). User.suspended is
// kept in step for display only, because a user can write their own User row (auth.updateMe).
export async function suspensionOf(db, user_id) {
  if (!db.Suspension || !user_id) return null;
  const [row] = await db.Suspension.filter({ user_id }, "-created_date", 1);
  return row ?? null;
}

// What a profile or brand goes back to on unsuspend: onboarding stays onboarding.
const restoreTo = (status) => (status === "onboarding" ? "onboarding" : "active");

/**
 * Suspend: every creator profile → suspended (and payouts held), active brand memberships →
 * suspended, brands left with no active owner → suspended (owner_suspended:<user>), the
 * Suspension row active (and User.suspended for display). Each profile and brand keeps
 * status_before_suspension. Unsuspend reverses only what suspending marked, back to that
 * status (an onboarding brand or profile stays onboarding); payout holds stay.
 * Returns { ok, changed (rows changed), details }.
 */
export async function setUserStatus(db, { user_id, status, note, actor }, deps = {}) {
  if (!["active", "suspended"].includes(status)) throw bad("status", "status must be active or suspended");
  const text = textIn(note, "note", { required: true });
  const user = await getById(db.User, user_id);
  if (!user) throw new ApiError("not_found", "That person doesn't exist.");
  if (status === "suspended" && user.id === actor) throw state("cannot_suspend_self", "You can't suspend yourself.");

  const details = { creator_profiles: 0, memberships: 0, brands: 0, payout_holds: 0, holds_failed: [] };
  const [profiles, suspension] = await Promise.all([db.CreatorProfile.filter({ user_id: user.id }, "-created_date", 20), suspensionOf(db, user.id)]);
  const was = !!suspension?.active;
  const marker = `owner_suspended:${user.id}`;
  if (status === "suspended") {
    for (const profile of profiles) {
      let payout_status = null;
      try {
        payout_status = await holdPayouts(profile, { reason: `Suspended: ${text}`, actor }, deps);
        details.payout_holds++;
      } catch (err) {
        // Suspension can't wait on Railway; the founder sees which holds to set by hand.
        console.warn("suspend: payout hold failed", profile.id, err?.message);
        details.holds_failed.push(profile.id);
      }
      const patch = {
        ...(profile.status !== "suspended" ? { status: "suspended", status_before_suspension: restoreTo(profile.status) } : {}),
        ...(payout_status ? { payout_status, payouts_ready: false } : {}),
      };
      if (Object.keys(patch).length) await db.CreatorProfile.update(profile.id, patch);
      if (patch.status) details.creator_profiles++;
    }
    const members = await db.BrandMember.filter({ user_id: user.id, status: "active" }, "-created_date", 50);
    for (const m of members) {
      await db.BrandMember.update(m.id, { status: "suspended" });
      details.memberships++;
    }
    for (const brand_id of [...new Set(members.filter((m) => m.role === "owner").map((m) => m.brand_id))]) {
      const owners = await db.BrandMember.filter({ brand_id, role: "owner", status: "active" }, "-created_date", 20);
      if (owners.length) continue;
      const brand = await getById(db.Brand, brand_id);
      if (!brand || brand.status === "suspended") continue;
      await db.Brand.update(brand.id, { status: "suspended", suspended_reason: marker, status_before_suspension: restoreTo(brand.status) });
      details.brands++;
    }
    const row = { active: true, note: text, set_by: actor, set_at: iso(deps.now), lifted_by: null, lifted_at: null };
    if (suspension) {
      if (!suspension.active) await db.Suspension.update(suspension.id, row);
    } else await db.Suspension.create({ user_id: user.id, ...row });
    if (!user.suspended) await db.User.update(user.id, { suspended: true });
  } else {
    for (const profile of profiles.filter((p) => p.status === "suspended")) {
      await db.CreatorProfile.update(profile.id, { status: restoreTo(profile.status_before_suspension), status_before_suspension: null });
      details.creator_profiles++;
    }
    for (const m of await db.BrandMember.filter({ user_id: user.id, status: "suspended" }, "-created_date", 50)) {
      await db.BrandMember.update(m.id, { status: "active" });
      details.memberships++;
    }
    for (const brand of await db.Brand.filter({ suspended_reason: marker }, "-created_date", 50)) {
      if (brand.status === "suspended") {
        await db.Brand.update(brand.id, { status: restoreTo(brand.status_before_suspension), suspended_reason: "", status_before_suspension: null });
        details.brands++;
      }
    }
    if (suspension?.active) await db.Suspension.update(suspension.id, { active: false, lifted_by: actor, lifted_at: iso(deps.now) });
    if (user.suspended) await db.User.update(user.id, { suspended: false });
  }
  const changed = details.creator_profiles + details.memberships + details.brands + (status === "suspended" ? (was ? 0 : 1) : (was ? 1 : 0));
  await audit(db, { actor, action: status === "suspended" ? "user.suspended" : "user.unsuspended", kind: "User", id: user.id, before: { suspended: was }, after: { suspended: status === "suspended", ...details }, note: text });
  return { ok: true, changed, details };
}

// ---------- admin_refund_to_wallet ----------

/**
 * Resumable: the submission.reversed AuditLog row is written last and marks the whole job
 * done. Until it exists, a retry calls Railway again with the same reverse:<submission> key
 * (Railway replays it, never reverses twice) and then finishes the takedown, the notes and
 * the audit. Base44's money_state alone proves nothing: Railway's mirror writes "reversed"
 * on its own as soon as the ledger moves, even when this call died before the takedown.
 */
export async function refundToWallet(db, { sub, note, actor }, deps = {}) {
  const text = textIn(note, "note", { required: true });
  if (!sub || sub.is_demo) throw new ApiError("not_found", "That video doesn't exist.");
  const [done] = await db.AuditLog.filter({ action: "submission.reversed", target_id: sub.id }, "-created_date", 1);
  if (done) throw state("already_reversed", "This video was already refunded.");
  if (sub.status !== "approved") throw state("not_approved", "Only an approved video can be refunded to the wallet.");
  const posting = await getById(db.Posting, sub.posting_id);
  if (posting?.funding !== "wallet") throw state("manual_funding", "This video was paid by hand, not from the wallet. Follow the money runbook.");

  const out = await rw(deps, "/v1/admin/reversals", { submission_id: sub.id, reason: text.slice(0, REASON_MAX), set_by: actor, idempotency_key: `reverse:${sub.id}` }, undefined, "reversal");
  const reversed_cents = Number.isSafeInteger(out?.reversed_cents) ? out.reversed_cents : 0;
  if (sub.money_state !== "reversed") await db.Submission.update(sub.id, { money_state: "reversed" });
  const [answer] = await db.Answer.filter({ submission_id: sub.id }, "-created_date", 1);
  const takenDown = await takeDownAnswer(db, answer, actor, deps.now ?? new Date());

  const [brand, creator] = await Promise.all([getById(db.Brand, sub.brand_id ?? posting.brand_id), getById(db.CreatorProfile, sub.creator_id)]);
  const question = posting.question_text ?? "this job";
  await send(deps, { user_id: creator?.user_id, event: "submission_reversed", data: { posting_id: posting.id, submission_id: sub.id, question, brand_name: brand?.name ?? "the brand", note: text } });
  await tellBrandTeam(db, deps, posting.brand_id, { event: "video_refunded", send_email: false, data: { posting_id: posting.id, submission_id: sub.id, question, creator_name: creatorName(creator), amount_cents: reversed_cents } });
  const resumed = sub.money_state === "reversed" || !!out?.replayed;
  await audit(db, { actor, action: "submission.reversed", kind: "Submission", id: sub.id, before: { money_state: sub.money_state ?? null }, after: { money_state: "reversed", reversed_cents, answer: takenDown, ...(resumed ? { resumed: true } : {}) }, note: text });
  return { ok: true, reversed_cents, ...(resumed ? { resumed: true } : {}) };
}

// ---------- admin_set_payout_hold ----------

export async function setPayoutHold(db, { profile, hold, reason, actor }, deps = {}) {
  boolIn(hold, "hold");
  const text = textIn(reason, "reason", { required: true, max: REASON_MAX });
  if (!profile) throw new ApiError("not_found", "That creator doesn't exist.");
  const out = await rw(deps, "/v1/admin/payout-holds", { creator_id: profile.id, hold, reason: text, set_by: actor });
  const payout_status = PAYOUT_STATUSES.has(out?.payout_status) ? out.payout_status : hold ? "on_hold" : profile.payout_status ?? "not_set_up";
  if (payout_status !== profile.payout_status) await db.CreatorProfile.update(profile.id, { payout_status, payouts_ready: payout_status === "ready" });
  await audit(db, { actor, action: hold ? "creator.payout_hold" : "creator.payout_release", kind: "CreatorProfile", id: profile.id, before: { payout_status: profile.payout_status ?? null }, after: { payout_status }, note: text });
  return { ok: true, payout_status };
}

// ---------- admin_money ----------

async function overview(db, deps) {
  const money = (await rw(deps, "/v1/admin/money", {})) ?? {};
  const list = (k) => (Array.isArray(money[k]) ? money[k] : []);
  const [holds, failed, stuck, reservations, refunds] = ["holds", "failed_payouts", "stuck_payouts", "reservations", "refunds"].map(list);
  const [creators, brands, postings] = await Promise.all([
    byIds(db.CreatorProfile, [...holds, ...failed, ...stuck].map((x) => x.creator_id)),
    byIds(db.Brand, [...reservations, ...refunds].map((x) => x.brand_id)),
    byIds(db.Posting, reservations.map((x) => x.posting_id)),
  ]);
  const withCreator = (x) => ({ ...x, creator_name: creators.has(x.creator_id) ? creatorName(creators.get(x.creator_id)) : null });
  return {
    ...money,
    holds: holds.map(withCreator),
    failed_payouts: failed.map(withCreator),
    stuck_payouts: stuck.map(withCreator),
    // Money set aside for a posting that isn't live any more is what a founder may give back.
    reservations: reservations
      .filter((r) => !LIVE.has(postings.get(r.posting_id)?.status))
      .map((r) => {
        const p = postings.get(r.posting_id);
        return { ...r, brand_name: brands.get(r.brand_id)?.name ?? null, posting: p ? { id: p.id, title: p.question_text ?? null, status: p.status } : null, can_give_back: !!p && GIVE_BACK.has(p.status) };
      }),
    refunds: refunds.map((x) => ({ ...x, brand_name: brands.get(x.brand_id)?.name ?? null })),
  };
}

const KEY_RE = /^[A-Za-z0-9:_-]{8,100}$/;
export const REFUND_TIMEOUT_MS = 60_000;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The refund's idempotency key. The screen should send one per confirm dialog; a retry
 * with the same key is the same refund, never a second one. Without one the key is built
 * from what the founder asked for (brand, amount, reason, UTC day), so a retry after a
 * timeout can't refund twice either. A second identical refund the same day needs a
 * different reason.
 */
export async function refundKey(input, { brand_id, amount_cents, reason, now }) {
  if (input.idempotency_key !== undefined && input.idempotency_key !== null) {
    if (typeof input.idempotency_key !== "string" || !KEY_RE.test(input.idempotency_key)) {
      throw bad("idempotency_key", "idempotency_key must be 8 to 100 letters, digits or : _ -");
    }
    return input.idempotency_key;
  }
  const day = iso(now).slice(0, 10).replace(/-/g, "");
  return `refund:${brand_id}:${amount_cents}:${(await sha256Hex(reason)).slice(0, 16)}:${day}`;
}

export async function moneyAction(db, input, { actor, ...deps } = {}) {
  const action = input?.action;
  if (!MONEY_ACTIONS.includes(action)) throw bad("action", `action must be one of: ${MONEY_ACTIONS.join(", ")}`);
  const now = deps.now ?? new Date();

  if (action === "overview") return overview(db, deps);

  if (action === "run_check") {
    const out = await rw(deps, "/v1/money/reconcile", {}, { timeoutMs: 60_000 });
    // Railway answers with its CheckRun ({ id, status: ok | mismatch | error, findings, … }),
    // or null when today's run of that kind already happened.
    const findings = Array.isArray(out?.findings) ? out.findings.length : null;
    await audit(db, { actor, action: "money.check_run", kind: "money", id: "reconcile", after: { check_id: out?.id ?? null, status: out?.status ?? null, ok: out?.status ? out.status === "ok" : null, findings } });
    return { check: out };
  }

  if (action === "set_switch") {
    if (!SWITCH_KEYS.includes(input.key)) throw bad("key", "key must be payouts or topups");
    const paused = boolIn(input.paused, "paused");
    const reason = textIn(input.reason, "reason", { required: true, max: REASON_MAX });
    const out = await rw(deps, "/v1/admin/switches", { key: input.key, paused, reason, set_by: actor });
    await audit(db, { actor, action: paused ? "money.pause" : "money.resume", kind: "money_switch", id: input.key, after: { paused }, note: reason });
    return { switches: out?.switches ?? out };
  }

  if (action === "refund_to_card") {
    if (!isRecordId(input.brand_id)) throw bad("brand_id", "brand_id is required");
    if (!Number.isSafeInteger(input.amount_cents) || input.amount_cents < 1 || input.amount_cents > MAX_REFUND_CENTS) throw bad("amount_cents", "amount_cents must be a whole number of cents above 0");
    const reason = textIn(input.reason, "reason", { required: true, max: REASON_MAX });
    const brand = await getById(db.Brand, input.brand_id);
    if (!brand) throw new ApiError("not_found", "That brand doesn't exist.");
    const idempotency_key = await refundKey(input, { brand_id: brand.id, amount_cents: input.amount_cents, reason, now });
    // Stripe refunds run inside the request; give them time, and never call a timeout "nothing changed".
    const out = await rw(deps, "/v1/admin/refunds", { brand_id: brand.id, amount_cents: input.amount_cents, reason, set_by: actor, idempotency_key }, { timeoutMs: REFUND_TIMEOUT_MS }, "refund");
    const refund_id = out?.refund_id ?? idempotency_key;
    // The same key again is the same refund (Railway carries it on, never repeats it): say so, and log it once.
    const logged = (await db.AuditLog.filter({ action: "wallet.refund_to_card", target_id: brand.id }, "-created_date", 200)).some((r) => r.after?.refund_id === refund_id);
    if (!logged) await audit(db, { actor, action: "wallet.refund_to_card", kind: "brand", id: brand.id, after: { amount_cents: input.amount_cents, refund_id, status: out?.status ?? null }, note: reason });
    return { refund_id, status: out?.status ?? null, repeated: logged };
  }

  // give_back
  if (!isRecordId(input.posting_id)) throw bad("posting_id", "posting_id is required");
  const posting = await getById(db.Posting, input.posting_id);
  if (!posting || posting.is_demo) throw new ApiError("not_found", "That posting doesn't exist.");
  if (!GIVE_BACK.has(posting.status)) throw state("posting_live", "This posting is still live. Close it first.");
  // A draft is cancelled first, so its old reserve key can't publish it unfunded later.
  if (posting.status === "draft") {
    await db.Posting.update(posting.id, { status: "cancelled", closed_at: iso(now) });
    await audit(db, { actor, action: "posting.cancel", kind: "posting", id: posting.id, before: { status: "draft" }, after: { status: "cancelled", by: "admin_give_back" } });
  }
  const at = (now instanceof Date ? now : new Date(now)).getTime();
  let out;
  try {
    out = await rw(deps, `/v1/reservations/${posting.id}/release`, { brand_id: posting.brand_id, idempotency_key: `give_back:${posting.id}:${at}` }, undefined, "give_back");
  } catch (err) {
    // The draft is already cancelled in Base44, so never say "nothing changed". Give back
    // again is safe: the posting stays in GIVE_BACK and release only moves what's left.
    if (posting.status !== "draft" || !(err instanceof ApiError)) throw err;
    const words = err.message.replace(/,? so nothing changed\./, ".");
    throw new ApiError(err.code, `The draft is cancelled now, but its money may still be set aside. ${words}`, { ...err.extras, posting_cancelled: true });
  }
  const released_cents = Number.isSafeInteger(out?.released_cents) ? out.released_cents : 0;
  await audit(db, { actor, action: "posting.give_back", kind: "posting", id: posting.id, after: { released_cents } });
  return { ok: true, released_cents, posting: { id: posting.id, status: posting.status === "draft" ? "cancelled" : posting.status } };
}

// ---------- admin_set_brand_money ----------

export async function setBrandMoney(db, { brand, approved, note, actor }, deps = {}) {
  boolIn(approved, "approved");
  const text = textIn(note, "note");
  if (!brand) throw new ApiError("not_found", "That brand doesn't exist.");
  const patch = approved
    ? { money_approved: true, money_approved_at: iso(deps.now), money_approved_by: actor }
    : { money_approved: false, money_approved_at: null, money_approved_by: null };
  await db.Brand.update(brand.id, patch);
  await audit(db, { actor, action: approved ? "brand.money_approved" : "brand.money_unapproved", kind: "brand", id: brand.id, before: { money_approved: !!brand.money_approved }, after: { money_approved: approved }, note: text });
  return { brand: brandMoneyOut({ ...brand, ...patch }) };
}

// ---------- guards used by other functions ----------

/** The live app, or an app that can't be told (no header): the strict side. */
export function isLiveApp(req) {
  const appId = req?.headers?.get?.("Base44-App-Id") ?? null;
  return !appId || appId === LIVE_APP_ID;
}

/** create_topup: real money (card, ACH) only for brands a founder approved. Test money isn't gated. */
export function assertMoneyApproved(brand, method) {
  if ((method === "card" || method === "ach") && !brand?.money_approved) {
    throw new ApiError("forbidden", "Card and bank top-ups open once Creatory approves your brand for the pilot.", { reason: "not_approved_for_money" });
  }
}

/** On the live app, nobody is paid by a brand they're an active member of. */
export async function refuseOwnBrand(db, { brand_id, user_ids, live }) {
  if (!live || !brand_id) return;
  for (const user_id of [...new Set(user_ids)].filter(Boolean)) {
    const rows = await db.BrandMember.filter({ brand_id, user_id, status: "active" }, "-created_date", 1);
    if (rows.length) throw state("own_brand", "A brand can't pay its own team for videos.");
  }
}

/** The user ids behind some submissions (their creators). */
export async function creatorUsersOf(db, submission_ids) {
  const subs = await byIds(db.Submission, submission_ids);
  const creators = await byIds(db.CreatorProfile, [...subs.values()].map((s) => s.creator_id));
  return [...creators.values()].map((c) => c.user_id).filter(Boolean);
}

/**
 * create_brand, accept_brand_invite, save_creator_profile (a new profile): a suspended
 * person can't start or join anything. Reads only server-only rows (Suspension, suspended
 * profiles and memberships): User.suspended can be cleared by its own user, so it never
 * lets anyone through (it can only refuse, which harms nobody else).
 */
export async function refuseSuspended(db, caller) {
  const refuse = () => new ApiError("forbidden", "Your account is suspended.", { reason: "suspended" });
  if (caller?.user?.suspended) throw refuse();
  const [suspension, profiles, members] = await Promise.all([
    suspensionOf(db, caller.user_id),
    db.CreatorProfile.filter({ user_id: caller.user_id, status: "suspended" }, "-created_date", 1),
    db.BrandMember.filter({ user_id: caller.user_id, status: "suspended" }, "-created_date", 1),
  ]);
  if (suspension?.active || profiles.length || members.length) throw refuse();
}
