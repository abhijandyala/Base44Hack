// Reports (Phase 10 card 2, docs/build/report-block-design.md). report_content files one
// Report row (status open) for the admin queues in shared/v1/admin.ts; nothing else changes.
//
//   message     a party to its conversation (the creator, or an active member of the brand)
//   submission  an active member of the video's brand
//   answer, posting, profile  anyone who can see it: a published answer, a posting that
//               isn't a draft or cancelled (open, full, paused, picking, closed, completed:
//               a creator with a video on it still sees a full or paused job), an active
//               creator profile
//               (answers and postings of a suspended brand are hidden, so not_found)
// Anything else answers not_found (never saying whether it exists); demo records do so on
// the live app. Own content (your message, your video, answer or profile, your brand's
// posting or answer) is invalid_state:own_content. Signed out, only answers can be reported:
// the row gets reporter_user_id "signed_out" and reporter_key, a keyed hash of the IP
// (reporterKey below), never the IP. One open report per reporter and target: reporting
// again replaces its reason and note (no note clears the old one). A shopper whose IP is
// unknown can't be told apart from another, so each of their reports is its own row.
//
// Functions take `db` (asServiceRole.entities) and a caller, so tests pass fakes.
import { secrets } from "base44:runtime";

import { getById, isRecordId } from "../access.ts";
import { ApiError } from "../response.ts";

export const SIGNED_OUT = "signed_out";
export const SHOPPER_NAME = "A shopper";
export const TARGET_KINDS = ["message", "submission", "answer", "profile", "posting"];
export const REASON_CODES = ["spam", "harassment", "fake_or_ai", "not_owner", "inappropriate", "other"];
export const NOTE_MAX = 1000;
const DAY = 24 * 60 * 60;
// Signed in: 10 a day per user. Signed out: 5 a day per IP, and 200 a day across every
// signed-out shopper together (signed_out_all), so the admin queue stays bounded even if a
// caller manages to look like many IPs.
export const REPORT_LIMITS = {
  signed_in: { name: "report_content", limit: 10, windowSeconds: DAY },
  signed_out: { name: "report_content_ip", limit: 5, windowSeconds: DAY, by: "ip" },
  signed_out_all: { name: "report_content_anon", limit: 200, windowSeconds: DAY, by: "all" },
};
// The posting statuses anyone can report: every status but draft and cancelled (not_found).
export const REPORTABLE_POSTING = new Set(["open", "full", "paused", "picking", "closed", "completed"]);
// The secret reporter_key is keyed with. Its own purpose prefix keeps it apart from the
// other uses of that secret, and from the rate-limit key (a plain salted hash).
const KEY_SECRET = "SIGNING_SECRET_BASE44_TO_RAILWAY";
const KEY_PREFIX = "creatory-report-ip:v1:";

const bad = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });
const notFound = () => new ApiError("not_found", "We couldn't find that.");
const ownContent = () => new ApiError("invalid_state", "You can't report your own content.", { reason: "own_content" });

/** Signed out, only an answer can be reported (the answer page's button). */
export function requireReporter(caller, target_kind) {
  if (!caller?.is_signed_in && target_kind !== "answer") throw new ApiError("unauthorized", "Sign in to report this.");
}

/** The checked input: { target_kind, target_id, reason_code, note? }. */
export function reportInput(input) {
  const { target_kind, target_id, reason_code, note } = input ?? {};
  if (!TARGET_KINDS.includes(target_kind)) throw bad("target_kind", `target_kind must be one of: ${TARGET_KINDS.join(", ")}`);
  if (typeof target_id !== "string" || target_id.trim() === "" || target_id.length > 64) throw bad("target_id", "target_id is required");
  if (!REASON_CODES.includes(reason_code)) throw bad("reason_code", `reason_code must be one of: ${REASON_CODES.join(", ")}`);
  if (note !== undefined && note !== null && typeof note !== "string") throw bad("note", "note must be text");
  const text = typeof note === "string" ? note.trim() : "";
  if (text.length > NOTE_MAX) throw bad("note", `Keep the note under ${NOTE_MAX} characters.`);
  return { target_kind, target_id, reason_code, ...(text ? { note: text } : {}) };
}

// An active member of the brand, whatever the brand's own status.
async function memberOf(db, user_id, brand_id) {
  if (!user_id || !isRecordId(brand_id)) return false;
  return (await db.BrandMember.filter({ brand_id, user_id, status: "active" }, "-created_date", 1)).length > 0;
}

// A suspended brand's answers and postings aren't shown publicly.
async function brandHidden(db, brand_id) {
  return (await getById(db.Brand, brand_id))?.status === "suspended";
}

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
function readSecret() {
  try {
    const v = secrets.get(KEY_SECRET);
    return typeof v === "string" && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Report.reporter_key for a signed-out shopper: HMAC-SHA256 of the IP with a server secret,
 * first 32 hex characters, so someone who can read Report can't brute-force the IP back and
 * it doesn't match the rate-limit key. Without the secret (a local run with no Railway
 * keys) it falls back to a salted SHA-256 under its own prefix. Null when the IP is unknown.
 * `secret` is for tests (undefined reads the app's secret, null forces the fallback).
 */
export async function reporterKey(ip, secret = undefined) {
  if (typeof ip !== "string" || !ip.trim() || ip === "unknown") return null;
  const key = secret === undefined ? readSecret() : secret;
  const enc = new TextEncoder();
  const msg = enc.encode(`${KEY_PREFIX}${ip.trim()}`);
  if (!key) return toHex(await crypto.subtle.digest("SHA-256", msg)).slice(0, 32);
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", k, msg)).slice(0, 32);
}

async function creatorUserOf(db, creator_id) {
  return (await getById(db.CreatorProfile, creator_id))?.user_id ?? null;
}

/**
 * Checks the reporter may see the target: not_found if not, own_content for their own.
 * `live` is whether this is the live app (demo records are hidden there).
 */
export async function checkTarget(db, caller, { target_kind, target_id }, { live }) {
  if (!isRecordId(target_id)) throw notFound();
  const me = caller?.is_signed_in ? caller.user_id : null;
  const hiddenDemo = (row) => !!row?.is_demo && live;

  if (target_kind === "message") {
    const m = await getById(db.Message, target_id);
    const convo = m ? await getById(db.Conversation, m.conversation_id) : null;
    if (!m || !convo || hiddenDemo(convo) || !me) throw notFound();
    const [asCreator, asBrand] = await Promise.all([creatorUserOf(db, convo.creator_id).then((u) => u === me), memberOf(db, me, convo.brand_id)]);
    if (!asCreator && !asBrand) throw notFound();
    const mine = m.sender_user_id === me || (m.sender === "brand" && asBrand && !asCreator) || (m.sender === "creator" && asCreator && !asBrand);
    if (mine) throw ownContent();
    return;
  }
  if (target_kind === "submission") {
    const s = await getById(db.Submission, target_id);
    if (!s || hiddenDemo(s) || !me || !(await memberOf(db, me, s.brand_id))) throw notFound();
    if ((await creatorUserOf(db, s.creator_id)) === me) throw ownContent();
    return;
  }
  if (target_kind === "answer") {
    const a = await getById(db.Answer, target_id);
    if (!a || a.status !== "published" || a.removed_by_admin || hiddenDemo(a) || (await brandHidden(db, a.brand_id))) throw notFound();
    if (me && ((await creatorUserOf(db, a.creator_id)) === me || (await memberOf(db, me, a.brand_id)))) throw ownContent();
    return;
  }
  if (target_kind === "profile") {
    const p = await getById(db.CreatorProfile, target_id);
    if (!p || p.status !== "active" || hiddenDemo(p)) throw notFound();
    if (me && p.user_id === me) throw ownContent();
    return;
  }
  if (target_kind === "posting") {
    const p = await getById(db.Posting, target_id);
    if (!p || !REPORTABLE_POSTING.has(p.status) || hiddenDemo(p) || (await brandHidden(db, p.brand_id))) throw notFound();
    if (me && (await memberOf(db, me, p.brand_id))) throw ownContent();
    return;
  }
  throw notFound();
}

/**
 * Writes the report, or updates the reporter's open one on the same target. A signed-out
 * report (reporter_user_id "signed_out") merges only on its reporter_key; without one (IP
 * unknown) it always gets its own row.
 */
export async function fileReport(db, { reporter_user_id, reporter_key, target_kind, target_id, reason_code, note }) {
  const signedOut = !!reporter_key || reporter_user_id === SIGNED_OUT;
  const who = signedOut ? { reporter_user_id: SIGNED_OUT, ...(reporter_key ? { reporter_key } : {}) } : { reporter_user_id };
  const [open] = signedOut && !reporter_key ? [] : await db.Report.filter({ ...who, target_kind, target_id, status: "open" }, "-created_date", 1);
  if (open) {
    // The note is replaced too: a second report without one clears the first one's.
    await db.Report.update(open.id, { reason_code, note: note ?? "" });
    return { ok: true, report_id: open.id, updated: true };
  }
  const row = await db.Report.create({ ...who, target_kind, target_id, reason_code, ...(note ? { note } : {}), status: "open" });
  return { ok: true, report_id: row.id, updated: false };
}

/** report_content after the rate limit: checks the target, then files the report. */
export async function reportContent(db, caller, data, { live }) {
  requireReporter(caller, data.target_kind);
  await checkTarget(db, caller, data, { live });
  const reporter = caller.is_signed_in ? { reporter_user_id: caller.user_id } : { reporter_user_id: SIGNED_OUT, reporter_key: await reporterKey(caller.ip) };
  return fileReport(db, { ...reporter, ...data });
}
