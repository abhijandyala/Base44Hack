// Video checks (Phase 5 card 4). When a submitted video arrives (dev-mode upload
// finished, or Mux says it's ready) Base44 sends it to Railway's POST /v1/checks.
// Railway answers through rw_check_result, which moves the submission:
//   pass         → ready (the brand can pick it)
//   needs_review → ready, human_needed (the brand sees it wasn't fully checked)
//   fail         → failed_check (the creator sees why and can try again)
// A "check_overdue" timer covers a Railway outage: if no result arrives it re-sends the
// video, and after an hour it hands the video to the brand as human_needed, so nothing
// sits on Pending forever. Results for an older attempt are ignored.
import { getById } from "../access.ts";
import { timerKey } from "./timers.ts";

export const ITEM_STATUSES = new Set(["pass", "fail", "needs_review"]);
export const REASON_CODES = new Set([
  "too_short", "too_long", "not_vertical", "no_audio", "duplicate", "product_not_visible",
  "question_not_answered", "unsafe_content", "likely_ai_generated", "face_not_shown", "upload_broken",
]);
// What a creator reads for each failing item. Only these can fail a video on their own.
export const PLAIN = {
  too_short: "It's shorter than 10 seconds. Film at least 10 seconds.",
  too_long: "It's longer than 60 seconds. Keep it under a minute.",
  not_vertical: "It's sideways. Hold your phone upright and film again.",
  no_audio: "There's no sound. Talk to the camera so shoppers hear your answer.",
  duplicate: "This video was already sent to Creatory. Film a new one yourself.",
  upload_broken: "The file didn't come through. Try uploading it again.",
};
// What a creator reads when a founder fails a video by hand (admin_review_check). These
// never fail a video automatically: cleanCheck only lets PLAIN codes fail.
export const REVIEW_PLAIN = {
  unsafe_content: "This video can't be shown on Creatory.",
  likely_ai_generated: "This video looks AI-generated. Film it yourself with your own item.",
};
// The AI's own answer on safe_content / not_ai_generated (Railway's aiItems sends it).
export const ITEM_ANSWERS = new Set(["yes", "no", "unsure"]);
export const CHECK_RESEND_MINUTES = 10;
export const CHECK_GIVE_UP_MINUTES = 60;

const unwrap = (answer) => answer?.data ?? answer;
const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : undefined);

// The body for Railway's POST /v1/checks; null if the video's file isn't known yet.
export async function checkRequest(db, sub) {
  const mp4 = sub.mux?.provider === "dev"
    ? sub.mux?.file_url
    // Mux: the static MP4 rendition (needs mp4_support on the asset; see video.ts).
    : sub.mux?.playback_id ? `https://stream.mux.com/${sub.mux.playback_id}/capped-1080p.mp4` : null;
  if (!mp4) return null;
  const posting = await getById(db.Posting, sub.posting_id);
  const product = posting?.product_id ? await getById(db.BrandProduct, posting.product_id) : null;
  const brief = posting?.brief ? [...(posting.brief.requirements ?? []), ...(posting.brief.shot_list ?? [])].join("\n").slice(0, 4000) : undefined;
  return {
    submission_id: sub.id,
    attempt: sub.attempt ?? 1,
    creator_id: sub.creator_id,
    posting_id: sub.posting_id,
    posting: {
      question_text: (posting?.question_text || "Answer the shopper's question about this product.").slice(0, 500),
      ...(brief ? { brief } : {}),
      product: { title: product?.title || posting?.title || "the product", ...(product?.image_url ? { image_url: product.image_url } : {}) },
    },
    media: { mp4_url: mp4 },
  };
}

// Sends the video to Railway and starts the overdue timer. Never throws: a video that
// couldn't be sent is picked up again by the timer (or, if even the timer can't be set,
// it stays Pending and shows on the admin list in Phase 10).
export async function sendForCheck({ db, railway, sub, now = new Date() }) {
  try {
    await railway(`/v1/timers/${encodeURIComponent(timerKey("check_overdue", sub.id))}`, {
      kind: "check_overdue", ref_id: sub.id, fire_at: new Date(now.getTime() + CHECK_RESEND_MINUTES * 60_000).toISOString(),
    }, { method: "PUT" });
  } catch (err) {
    console.warn("check_overdue timer not set", sub.id, err?.message);
  }
  try {
    const body = await checkRequest(db, sub);
    if (!body) return { sent: false, reason: "no_file" };
    unwrap(await railway("/v1/checks", body));
    return { sent: true };
  } catch (err) {
    console.warn("check not sent", sub.id, err?.message);
    return { sent: false, reason: "railway" };
  }
}

// Keeps only the fields the contract allows, so nothing Railway adds (or a sentiment
// field, ever) is stored or shown.
export function cleanCheck(check, now = new Date()) {
  if (!check || typeof check !== "object" || !ITEM_STATUSES.has(check.status)) return null;
  const items = (Array.isArray(check.items) ? check.items : []).slice(0, 20).flatMap((i) => {
    if (!i || !ITEM_STATUSES.has(i.status) || !REASON_CODES.has(i.reason_code)) return [];
    const ev = i.evidence ?? {};
    const evidence = {
      ...(Number.isInteger(ev.t_ms) && ev.t_ms >= 0 ? { t_ms: ev.t_ms } : {}),
      ...(text(ev.quote, 300) ? { quote: text(ev.quote, 300) } : {}),
    };
    const confidence = Math.min(1, Math.max(0, Number(i.confidence) || 0));
    return [{ criterion: text(i.criterion, 40) ?? i.reason_code, status: i.status, confidence, evidence, reason_code: i.reason_code, ...(ITEM_ANSWERS.has(i.answer) ? { answer: i.answer } : {}) }];
  });
  // Only the deterministic codes may fail a video; anything else failing becomes a review.
  const AUTO = new Set(Object.keys(PLAIN));
  const fixed = items.map((i) => (i.status === "fail" && !AUTO.has(i.reason_code) ? { ...i, status: "needs_review" } : i));
  const status = fixed.some((i) => i.status === "fail") ? "fail" : check.status === "pass" && fixed.every((i) => i.status === "pass") ? "pass" : "needs_review";
  return {
    status,
    items: fixed,
    human_needed: status === "needs_review",
    model: text(check.model, 80) ?? "unknown",
    checked_at: Number.isFinite(Date.parse(check.checked_at)) ? new Date(check.checked_at).toISOString() : now.toISOString(),
  };
}

// A safe_content item moderation actually flagged (confidence > 0) that no founder has
// reviewed yet. While one is there the video waits for Creatory: it's in the admin Checks
// queue, and the brand can't approve it (review.ts, reason needs_creatory_check).
export const isUnreviewedUnsafe = (i) =>
  !!i && (i.criterion === "safe_content" || i.reason_code === "unsafe_content") && i.status === "needs_review" && !i.reviewed_at && Number(i.confidence) > 0;
export const awaitsCreatoryCheck = (sub) =>
  !!sub && !sub.is_demo && sub.check?.human_needed !== false && (Array.isArray(sub.check?.items) ? sub.check.items : []).some(isUnreviewedUnsafe);

// The creator's view of a failed check: what to fix, in plain words.
export function problemsFor(check) {
  if (!check?.items) return [];
  const texts = { ...REVIEW_PLAIN, ...PLAIN };
  return [...new Set(check.items.filter((i) => i.status === "fail").map((i) => texts[i.reason_code]).filter(Boolean))];
}

async function brandUserIds(db, brand_id) {
  const members = await db.BrandMember.filter({ brand_id, status: "active" }, "-created_date", 20);
  return [...new Set(members.map((m) => m.user_id).filter(Boolean))];
}

// rw_check_result. `notify(input)` sends one notification; tests pass their own.
export async function applyCheckResult({ db, railway, notify, body, now = new Date() }) {
  const { submission_id, attempt } = body ?? {};
  if (typeof submission_id !== "string" || !Number.isInteger(attempt)) return { status: 400, out: { code: "invalid_input", message: "submission_id and attempt are required." } };
  const check = cleanCheck(body.check, now);
  if (!check) return { status: 400, out: { code: "invalid_input", message: "check is missing or not valid." } };
  const sub = await getById(db.Submission, submission_id);
  if (!sub) return { status: 200, out: { ok: true, ignored: "gone" } };
  if ((sub.attempt ?? 1) !== attempt) return { status: 200, out: { ok: true, ignored: "stale_attempt" } };
  if (!["checking", "processing"].includes(sub.status)) return { status: 200, out: { ok: true, ignored: sub.status } };

  const next = check.status === "fail" ? "failed_check" : "ready";
  await db.Submission.update(sub.id, { status: next, check });
  await railway(`/v1/timers/${encodeURIComponent(timerKey("check_overdue", sub.id))}`, null, { method: "DELETE" }).catch(() => undefined);

  if (!sub.is_demo) {
    const posting = await getById(db.Posting, sub.posting_id);
    const creator = await getById(db.CreatorProfile, sub.creator_id);
    const label = posting?.question_text || posting?.title || "your video";
    const send = (input) => notify(input).catch((e) => console.warn(`rw_check_result: notify failed (${e?.message})`));
    if (creator?.user_id) {
      await send(next === "failed_check"
        ? { user_id: creator.user_id, event: "submission_failed_check", data: { posting_id: sub.posting_id, question: label, problems: problemsFor(check) } }
        : { user_id: creator.user_id, event: "submission_received", data: { posting_id: sub.posting_id, question: label } });
    }
    if (next === "ready") {
      for (const user_id of await brandUserIds(db, sub.brand_id)) {
        await send({ user_id, event: "submission_ready", data: { posting_id: sub.posting_id, submission_id: sub.id, question: label, creator_name: creator?.first_name ?? creator?.display_name ?? "A creator", human_needed: check.human_needed } });
      }
    }
  }
  return { status: 200, out: { ok: true, updated: next } };
}

// The check_overdue timer (rw_timer_fired): no result yet, so send again; after an hour,
// give the video to the brand marked as not fully checked.
export async function checkOverdue({ db, railway, notify, ref_id, now = new Date() }) {
  const sub = await getById(db.Submission, ref_id);
  if (!sub) return { ok: true, ignored: "gone" };
  if (sub.status !== "checking") return { ok: true, ignored: sub.status };
  const since = Date.parse(sub.sent_at ?? sub.created_date ?? "");
  if (Number.isFinite(since) && now.getTime() - since >= CHECK_GIVE_UP_MINUTES * 60_000) {
    const check = { status: "needs_review", items: [], human_needed: true, model: "none", checked_at: now.toISOString() };
    return { ok: true, ...(await applyCheckResult({ db, railway, notify, body: { submission_id: sub.id, attempt: sub.attempt ?? 1, check }, now })).out, gave_up: true };
  }
  const body = await checkRequest(db, sub);
  if (body) await railway("/v1/checks", body).catch((e) => console.warn("check resend failed", sub.id, e?.message));
  return { ok: true, resent: !!body, next: { key: timerKey("check_overdue", sub.id), fire_at: new Date(now.getTime() + CHECK_RESEND_MINUTES * 60_000).toISOString() } };
}
