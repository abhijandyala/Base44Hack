// Watching submitted videos (Phase 5 card 5).
//
// Brands: before they pick, they watch a watermarked copy. With Mux on, that's a second
// asset with the watermark burned in, played with a 1-hour signed token (the clean
// original stays private until approval in Phase 6). In dev mode (Mux slots blank) the
// player shows the original Base44 file under a "Preview" label: not real protection,
// since the file URL works for anyone who has it.
//
// Creators: watch their own attempts (their own video, no watermark), signed the same way.
import { getById } from "../access.ts";

export const PREVIEW_SECONDS = 3600;
// Statuses a brand may watch: the video passed its check (or was decided after).
export const BRAND_CAN_WATCH = new Set(["ready", "changes_requested", "approved", "declined", "not_picked"]);
// Statuses with a video file to watch for its creator.
export const CREATOR_CAN_WATCH = new Set(["checking", "ready", "changes_requested", "approved", "declined", "failed_check", "not_picked"]);

const DEV_NOTE = "Preview only. In test mode this isn't real protection: the file can be shared.";

// { kind: "hls" | "file", url, poster, watermarked, label?, note?, expires_at } or
// { pending: true } while the watermarked copy is still being made.
export async function submissionPlayback(provider, sub, { forBrand, now = new Date() }) {
  const expires_at = new Date(now.getTime() + PREVIEW_SECONDS * 1000).toISOString();
  if (sub.mux?.provider === "dev" || provider.mode !== "mux") {
    if (!sub.mux?.file_url) return null;
    return { kind: "file", url: sub.mux.file_url, poster: null, watermarked: false, ...(forBrand ? { label: "Preview", note: DEV_NOTE } : {}), expires_at };
  }
  const policy = provider.signing === "signed" ? "signed" : "public";
  if (forBrand) {
    if (!sub.mux?.preview_playback_id) return { pending: true };
    const p = await provider.playback({ mux_playback_id: sub.mux.preview_playback_id, playback_policy: policy });
    return p ? { ...p, watermarked: true, label: "Preview", expires_at } : null;
  }
  const p = sub.mux?.playback_id ? await provider.playback({ mux_playback_id: sub.mux.playback_id, playback_policy: policy }) : null;
  return p ? { ...p, watermarked: false, expires_at } : null;
}

// mux_webhook: the original is ready, so make the watermarked copy (Mux only). Never
// throws: without a copy the brand sees "preview is being made" until it's retried.
export async function makePreview({ db, provider, sub, watermarkUrl }) {
  if (provider.mode !== "mux" || !sub.mux?.asset_id || sub.mux?.preview_asset_id) return null;
  try {
    const out = await provider.createPreview({ assetId: sub.mux.asset_id, submissionId: sub.id, watermarkUrl });
    if (out?.asset_id) await db.Submission.update(sub.id, { mux: { ...sub.mux, preview_asset_id: out.asset_id } });
    return out;
  } catch (err) {
    console.warn("preview not made", sub.id, err?.message);
    return null;
  }
}

// mux_webhook: the watermarked copy's events ("preview:<submission id>").
export async function applyPreviewEvent(db, event, target) {
  const sub = await getById(db.Submission, target.id);
  if (!sub) return { ignored: "no_submission" };
  const data = event?.data ?? {};
  if (sub.mux?.preview_asset_id && data.id && data.id !== sub.mux.preview_asset_id) return { ignored: "stale" };
  if (event.type === "video.asset.ready") {
    const pb = (Array.isArray(data.playback_ids) ? data.playback_ids : [])[0];
    if (!pb?.id) return { ignored: "no_playback" };
    if (sub.mux?.preview_playback_id === pb.id) return { duplicate: true };
    await db.Submission.update(sub.id, { mux: { ...sub.mux, preview_asset_id: data.id ?? sub.mux?.preview_asset_id, preview_playback_id: pb.id } });
    return { updated: "preview_ready" };
  }
  if (event.type === "video.asset.errored") {
    // Cleared, so the brand sees "being made" and an admin can make it again.
    await db.Submission.update(sub.id, { mux: { ...sub.mux, preview_asset_id: null } });
    return { updated: "preview_failed" };
  }
  return { ignored: "event_type" };
}
