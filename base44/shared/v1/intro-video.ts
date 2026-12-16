// Intro video state (Phase 4 card 4). The current video stays on the profile while a
// new one uploads: the new one lives in intro.pending until it's ready, then
// replaces the old. Every change is keyed by the upload id, so a late or repeated
// event for an older upload changes nothing.

import { applyAnswerEvent } from "./answers.ts";
import { durationOk, readPassthrough } from "../video.ts";
import { applySubmissionMuxEvent } from "./submissions.ts";
import { applyPreviewEvent } from "./previews.ts";

export const PENDING_HOURS = 6;

export function pendingFor(up, { duration_s, width, height }) {
  return {
    upload_id: up.upload_id,
    provider: up.mode,
    duration_s,
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    started_at: new Date().toISOString(),
    expires_at: up.expires_at,
  };
}

// The pending upload promoted to the current intro.
export function promote(pending, extra) {
  return {
    status: "ready",
    provider: pending.provider,
    duration_s: extra.duration_s ?? pending.duration_s,
    ...(pending.width ? { width: pending.width } : {}),
    ...(pending.height ? { height: pending.height } : {}),
    updated_at: new Date().toISOString(),
    ...extra,
  };
}

// A verified Mux webhook event. `db` is asServiceRole.entities. Returns what
// happened, for the webhook's reply and for tests.
export async function applyMuxEvent(db, event, opts = {}) {
  const type = event?.type;
  const data = event?.data ?? {};
  const isUpload = typeof type === "string" && type.startsWith("video.upload.");
  const passthrough = isUpload ? data.new_asset_settings?.passthrough : data.passthrough;
  const target = readPassthrough(passthrough);
  if (!target) return { ignored: "no_passthrough" };
  if (target.purpose === "submission") return applySubmissionMuxEvent(db, event, opts);
  if (target.purpose === "preview") return applyPreviewEvent(db, event, target);
  if (target.purpose === "answer") return applyAnswerEvent(db, event, target);
  if (target.purpose !== "intro") return { ignored: "not_intro" };

  const profile = (await db.CreatorProfile.filter({ id: target.id }))[0];
  if (!profile) return { ignored: "no_profile" };
  const intro = profile.intro ?? { status: "none" };
  if (event.id && intro.last_event_id === event.id) return { duplicate: true };

  const uploadId = isUpload ? data.id : data.upload_id;
  const pending = intro.pending;
  if (!pending?.upload_id || pending.provider !== "mux" || pending.upload_id !== uploadId) return { ignored: "stale" };

  const stamp = event.id ? { last_event_id: event.id } : {};
  let next;
  if (type === "video.upload.asset_created") {
    next = { ...intro, ...stamp, status: intro.status === "ready" ? "ready" : "processing", pending: { ...pending, asset_id: data.asset_id } };
  } else if (type === "video.asset.ready") {
    const ids = Array.isArray(data.playback_ids) ? data.playback_ids : [];
    const pb = ids.find((p) => p.policy === "public") ?? ids[0];
    if (!pb?.id) {
      next = { ...intro, ...stamp, pending: { ...pending, error: "upload_broken" } };
    } else if (typeof data.duration === "number" && !durationOk("intro", data.duration)) {
      next = { ...intro, ...stamp, status: intro.status === "processing" ? "none" : intro.status, pending: { ...pending, error: "wrong_length" } };
    } else {
      next = promote(pending, { mux_playback_id: pb.id, playback_policy: pb.policy === "signed" ? "signed" : "public", duration_s: typeof data.duration === "number" ? data.duration : pending.duration_s, ...stamp });
    }
  } else if (type === "video.asset.errored" || type === "video.upload.errored" || type === "video.upload.cancelled") {
    next = { ...intro, ...stamp, status: intro.status === "processing" ? "none" : intro.status, pending: { ...pending, error: "upload_broken" } };
  } else {
    return { ignored: "event_type" };
  }
  await db.CreatorProfile.update(profile.id, { intro: next });
  return { updated: next.status, error: next.pending?.error ?? null };
}

export const clearedIntro = () => ({ status: "none", updated_at: new Date().toISOString() });
