// Applying with a video (Phase 5 card 1). A creator who owns the product takes a
// spot on a posting and uploads a 10-60 s video; the Submission is "uploading" until
// the file arrives, then "checking" (shown as Pending) until card 3's check decides.
//
// Spots are decided in Railway Postgres (/v1/spots/claim), one posting at a time,
// because Base44 has no transactions and two creators could both take the last spot.
// The Posting's spots_taken mirrors Railway's count. A creator holds one spot per
// posting: a retry (attempt 2+) keeps it, withdrawing or an expired upload frees it.
//
// Everything here takes `db` (asServiceRole.entities), the video `provider` and a
// `railway(path, body)` caller, so tests pass their own.
import { getById, isRecordId } from "../access.ts";
import { ApiError } from "../response.ts";
import { DURATION, durationOk, passthroughFor, readPassthrough } from "../video.ts";
import { creatorJob, liveItems, OPEN_SUBMISSION } from "./marketplace.ts";
import { sendForCheck } from "./check-results.ts";

export const UPLOAD_HOURS = 24;
// Statuses that hold the creator's spot. failed_check and changes_requested keep it,
// so the retry lands in the same spot.
export const HOLDS_SPOT = new Set([...OPEN_SUBMISSION, "failed_check"]);
// A creator can't send a second video to a job they already have going or that
// declined them; withdrawn, expired and not-picked videos let them apply again.
export const BLOCKS_NEW = new Set([...HOLDS_SPOT, "declined"]);
export const RETRYABLE = new Set(["failed_check", "changes_requested"]);
export const capOf = (p) => p.submission_cap ?? (p.answers_wanted ?? 1) * 5;

const state = (reason, message) => new ApiError("invalid_state", message, { reason });
const bad = (field, message, reason) => new ApiError("invalid_input", message, { reason, field_errors: [{ field, message }] });

export function checkDuration(seconds) {
  if (!durationOk("submission", seconds)) {
    const { min, max } = DURATION.submission;
    throw bad("duration_s", `Keep it between ${min} and ${max} seconds.`, "wrong_length");
  }
}

const unwrap = (answer) => answer?.data ?? answer;

// The spot count Railway reports, mirrored on the Posting, with open <-> full.
export async function syncSpots(db, posting, taken) {
  if (typeof taken !== "number") return;
  const full = taken >= capOf(posting);
  const patch = { spots_taken: taken };
  if (full && posting.status === "open") patch.status = "full";
  if (!full && posting.status === "full") patch.status = "open";
  if (patch.spots_taken !== posting.spots_taken || patch.status) await db.Posting.update(posting.id, patch);
}

export async function releaseSpot(db, railway, posting, holder) {
  try {
    const out = unwrap(await railway("/v1/spots/release", { posting_id: posting.id, holder }));
    await syncSpots(db, posting, out?.taken);
  } catch (err) {
    // The spot stays taken in Railway; card 2's sweep frees it later.
    console.error("spots/release failed", posting.id, err?.message);
  }
}

// Cancels the 24-hour upload timer; best effort, because rw_timer_fired re-checks.
export async function dropUploadTimer(railway, id) {
  try {
    await railway(`/v1/timers/${encodeURIComponent(`upload_expiry:${id}`)}`, null, { method: "DELETE" });
  } catch (err) {
    console.warn("upload timer cancel failed", id, err?.message);
  }
}

// Starts a new upload on `sub` and records it. Returns the function's answer.
async function openUpload(db, provider, railway, sub, { duration_s, corsOrigin, now }) {
  let up;
  try {
    up = await provider.createUpload({ purpose: "submission", passthrough: passthroughFor("submission", sub.id), corsOrigin });
  } catch {
    throw new ApiError("temporary_failure", "We couldn't start the upload. Try again in a minute.");
  }
  const expires = new Date(now.getTime() + UPLOAD_HOURS * 3600_000).toISOString();
  await db.Submission.update(sub.id, {
    status: "uploading",
    upload_expires_at: expires,
    mux: { upload_id: up.upload_id, provider: up.mode, duration_s },
  });
  // Railway gives the spot back if the video hasn't arrived by then (rw_timer_fired).
  try {
    await railway(`/v1/timers/${encodeURIComponent(`upload_expiry:${sub.id}`)}`, { kind: "upload_expiry", ref_id: sub.id, fire_at: expires }, { method: "PUT" });
  } catch {
    throw new ApiError("temporary_failure", "We couldn't start the upload. Try again in a minute.");
  }
  return { submission_id: sub.id, mode: up.mode, upload_id: up.upload_id, upload_url: up.upload_url, max_bytes: up.max_bytes, expires_at: expires };
}

// create_video_upload with purpose "submission".
export async function startSubmission({ db, profile, input, provider, railway, corsOrigin = null, now = new Date() }) {
  checkDuration(input.duration_s);
  if (!isRecordId(input.posting_id)) throw bad("posting_id", "posting_id is required.");
  if (!isRecordId(input.ownership_id)) throw bad("ownership_id", "Pick the item you own.");

  const posting = await getById(db.Posting, input.posting_id);
  if (!posting || posting.status === "draft") throw new ApiError("not_found", "That job doesn't exist.");
  const brand = await getById(db.Brand, posting.brand_id);
  const open = posting.status === "open" || posting.status === "full";
  if (!open || Date.parse(posting.deadline_at) <= now.getTime() || brand?.status !== "active") {
    throw state("posting_not_open", "This job isn't taking videos anymore.");
  }

  const subs = await db.Submission.filter({ posting_id: posting.id, creator_id: profile.id }, "-created_date", 20);
  const resume = subs.find((s) => s.status === "uploading");
  if (resume) return openUpload(db, provider, railway, resume, { duration_s: input.duration_s, corsOrigin, now });
  if (subs.some((s) => BLOCKS_NEW.has(s.status))) throw state("already_submitted", "You already sent a video for this job.");

  const item = await getById(db.Ownership, input.ownership_id);
  if (!item || item.creator_id !== profile.id || item.removed_at) throw new ApiError("not_found", "That item isn't in My stuff.");
  if (item.product_id !== posting.product_id) throw bad("ownership_id", "That item isn't the product this job is about.", "wrong_item");
  if (posting.requires_proof && item.proof?.status !== "verified") throw state("ownership_not_verified", "Verify that you own it first.");

  const product = await getById(db.BrandProduct, posting.product_id);
  const job = creatorJob({ posting, brand, product }, { items: liveItems([item]), attributes: profile.attributes ?? [], submissions: [], now });
  if (job.match === "does_not_meet") throw state("does_not_match", "This job is looking for different details.");

  const cap = capOf(posting);
  if ((posting.spots_taken ?? 0) >= cap) throw state("posting_full", "All the spots on this job are taken.");
  let claim;
  try {
    claim = unwrap(await railway("/v1/spots/claim", { posting_id: posting.id, holder: profile.id, cap }));
  } catch {
    throw new ApiError("temporary_failure", "We couldn't save your spot. Try again in a minute.");
  }
  if (!claim?.ok) {
    await syncSpots(db, posting, claim?.taken);
    throw state("posting_full", "All the spots on this job are taken.");
  }

  let sub;
  try {
    sub = await db.Submission.create({
      posting_id: posting.id,
      brand_id: posting.brand_id,
      creator_id: profile.id,
      ownership_id: item.id,
      attempt: 1,
      status: "uploading",
      upload_expires_at: new Date(now.getTime() + UPLOAD_HOURS * 3600_000).toISOString(),
      price_cents: posting.price_cents,
      fee_cents: posting.fee_cents ?? 0,
      money_state: "none",
    });
    const out = await openUpload(db, provider, railway, sub, { duration_s: input.duration_s, corsOrigin, now });
    await syncSpots(db, posting, claim.taken);
    return out;
  } catch (err) {
    if (sub) await db.Submission.update(sub.id, { status: "withdrawn" }).catch(() => {});
    await releaseSpot(db, railway, posting, profile.id);
    throw err;
  }
}

// The creator's own submission, or not_found (no hint whether it exists).
export async function ownSubmission(db, profile, submission_id) {
  const sub = await getById(db.Submission, submission_id);
  if (!sub || sub.creator_id !== profile.id) throw new ApiError("not_found", "That video doesn't exist.");
  return sub;
}

// True when a later attempt replaces this one.
async function isReplaced(db, sub) {
  const later = await db.Submission.filter({ replaces_id: sub.id }, "-created_date", 5);
  return later.some((s) => s.status !== "withdrawn");
}

// retry_submission: attempt n+1 in the same spot, for failed_check or changes_requested.
export async function retrySubmission({ db, profile, input, provider, railway, corsOrigin = null, now = new Date() }) {
  checkDuration(input.duration_s);
  const prev = await ownSubmission(db, profile, input.submission_id);
  if (!RETRYABLE.has(prev.status) || (await isReplaced(db, prev))) throw state("not_your_turn", "This video can't be sent again right now.");
  const posting = await getById(db.Posting, prev.posting_id);
  if (!posting || ["closed", "cancelled", "completed"].includes(posting.status) || Date.parse(posting.deadline_at) <= now.getTime()) {
    throw state("posting_not_open", "This job isn't taking videos anymore.");
  }
  const sub = await db.Submission.create({
    posting_id: prev.posting_id,
    brand_id: prev.brand_id,
    creator_id: profile.id,
    ownership_id: prev.ownership_id,
    attempt: (prev.attempt ?? 1) + 1,
    replaces_id: prev.id,
    status: "uploading",
    upload_expires_at: new Date(now.getTime() + UPLOAD_HOURS * 3600_000).toISOString(),
    price_cents: prev.price_cents,
    fee_cents: prev.fee_cents ?? 0,
    money_state: "none",
    ...(prev.changes ? { changes: prev.changes } : {}),
  });
  return openUpload(db, provider, railway, sub, { duration_s: input.duration_s, corsOrigin, now });
}

// withdraw_submission: the creator gives up the job. Frees the spot. Not once approved.
export async function withdrawSubmission({ db, profile, input, railway }) {
  const sub = await ownSubmission(db, profile, input.submission_id);
  if (sub.status === "approved") throw state("already_approved", "An approved video can't be withdrawn.");
  if (!HOLDS_SPOT.has(sub.status) || (await isReplaced(db, sub))) throw state("not_your_turn", "This video isn't in play anymore.");
  await db.Submission.update(sub.id, { status: "withdrawn" });
  // Giving up a retry gives up the job: the videos it replaced go too, or the failed
  // one would come back into play without a spot.
  let prevId = sub.replaces_id;
  for (let i = 0; prevId && i < 20; i++) {
    const prev = await getById(db.Submission, prevId);
    if (!prev || prev.creator_id !== profile.id) break;
    if (HOLDS_SPOT.has(prev.status)) await db.Submission.update(prev.id, { status: "withdrawn" });
    prevId = prev.replaces_id;
  }
  if (sub.status === "uploading") await dropUploadTimer(railway, sub.id);
  const posting = await getById(db.Posting, sub.posting_id);
  if (posting) await releaseSpot(db, railway, posting, profile.id);
  return { ok: true };
}

// Dev video mode: the browser uploaded the file to Base44 storage and confirms it.
// `checkFile(url)` throws when the file isn't this app's video; it runs only after the
// submission is known to be the caller's, so nothing is said about other people's.
export async function completeSubmissionUpload({ db, profile, input, railway = null, checkFile = async () => {}, now = new Date() }) {
  const sub = await ownSubmission(db, profile, input.submission_id);
  if (sub.status !== "uploading" || sub.mux?.upload_id !== input.upload_id) throw state("upload_not_open", "That upload isn't open anymore. Start again.");
  if (sub.mux?.provider !== "dev") throw state("not_dev_mode", "This upload finishes on its own.");
  if (Date.parse(sub.upload_expires_at ?? "") < now.getTime()) throw state("upload_expired", "That upload expired. Start again.");
  await checkFile(input.file_url);
  const mux = { ...sub.mux, file_url: input.file_url };
  await db.Submission.update(sub.id, { status: "checking", mux, sent_at: now.toISOString() });
  if (railway) {
    await dropUploadTimer(railway, sub.id);
    await sendForCheck({ db, railway, sub: { ...sub, status: "checking", mux, sent_at: now.toISOString() }, now });
  }
  return { submission: { id: sub.id, status: "checking" } };
}

// Mux events for a submission (passthrough "submission:<id>"). Late or repeated events
// for an older upload change nothing. `dropIfBlocked(sub)` (mux_webhook passes it, from
// block-guards.ts) withdraws an upload that finished after a block landed and returns true;
// the event then moves nothing on.
export async function applySubmissionMuxEvent(db, event, { onChecking = null, dropIfBlocked = null } = {}) {
  const type = event?.type;
  const data = event?.data ?? {};
  const isUpload = typeof type === "string" && type.startsWith("video.upload.");
  const target = readPassthrough(isUpload ? data.new_asset_settings?.passthrough : data.passthrough);
  if (!target || target.purpose !== "submission") return { ignored: "not_submission" };
  const sub = await getById(db.Submission, target.id);
  if (!sub) return { ignored: "no_submission" };
  if (event.id && sub.mux?.last_event_id === event.id) return { duplicate: true };
  const uploadId = isUpload ? data.id : data.upload_id;
  if (sub.mux?.provider !== "mux" || sub.mux?.upload_id !== uploadId) return { ignored: "stale" };
  if (!["uploading", "processing"].includes(sub.status)) return { ignored: "not_uploading" };
  const arrived = type === "video.upload.asset_created" || type === "video.asset.ready";
  if (sub.status === "uploading" && arrived && dropIfBlocked && (await dropIfBlocked(sub))) return { ignored: "blocked" };

  const mux = { ...sub.mux, ...(event.id ? { last_event_id: event.id } : {}) };
  let patch;
  if (type === "video.upload.asset_created") {
    patch = { status: "processing", mux: { ...mux, asset_id: data.asset_id } };
  } else if (type === "video.asset.ready") {
    const ids = Array.isArray(data.playback_ids) ? data.playback_ids : [];
    const pb = ids[0];
    if (!pb?.id) patch = { status: "uploading", mux: { ...mux, error: "upload_broken" } };
    else if (typeof data.duration === "number" && !durationOk("submission", data.duration)) patch = { status: "uploading", mux: { ...mux, error: "wrong_length" } };
    else patch = { status: "checking", sent_at: new Date().toISOString(), mux: { ...mux, asset_id: data.id ?? mux.asset_id, playback_id: pb.id, duration_s: data.duration ?? mux.duration_s } };
  } else if (["video.asset.errored", "video.upload.errored", "video.upload.cancelled"].includes(type)) {
    patch = { status: "uploading", mux: { ...mux, error: "upload_broken" } };
  } else {
    return { ignored: "event_type" };
  }
  await db.Submission.update(sub.id, patch);
  // The video is ready: send it for its check (mux_webhook passes onChecking).
  if (patch.status === "checking" && onChecking) await onChecking({ ...sub, ...patch });
  return { updated: patch.status, error: patch.mux.error ?? null };
}
