// Approved videos become public answers (Phase 7 card 1).
//
//   approve → Answer "processing" (review.ts) → makePublicAnswer:
//     Mux:  a public copy with "Paid by [Brand]" burned in plus captions; its ready
//           event (mux_webhook, "answer:<id>") moves the Answer to "ready". The clean
//           original also gets an MP4 rendition for the brand's download.
//     Dev:  no copy can be made, so the Answer is "ready" at once and plays the original
//           file; the player shows the disclosure on top instead of it being burned in.
//   ready → published (the brand publishes it) ⇄ withdrawn.
import { getById } from "../access.ts";

export const DEV_NOTE = "Test mode: the disclosure is shown by the player, not burned into the video.";
export const DOWNLOAD_SECONDS = 300;
// What a brand may do from each status.
export const NEXT = {
  publish: new Set(["ready", "withdrawn"]),
  withdraw: new Set(["ready", "published"]),
};
export const CAN_DOWNLOAD = new Set(["ready", "published", "withdrawn"]);

const overlayUrlFor = (appUrl, brandId) => `${appUrl}/functions/answer_overlay?brand=${encodeURIComponent(brandId)}`;

// After approval. Never throws: on failure the Answer stays "processing" with the
// reason in public.error, and makePublicAnswer can be run again.
export async function makePublicAnswer({ db, provider, answer, sub, appUrl }) {
  try {
    if (provider.mode !== "mux" || sub.mux?.provider === "dev" || !sub.mux?.asset_id) {
      const file_url = sub.mux?.file_url ?? null;
      if (!file_url) {
        await db.Answer.update(answer.id, { public: { ...(answer.public ?? {}), provider: "dev", error: "no_file" } });
        return { status: "processing", error: "no_file" };
      }
      await db.Answer.update(answer.id, { status: answer.status === "processing" ? "ready" : answer.status, public: { provider: "dev", file_url, note: DEV_NOTE } });
      return { status: "ready", mode: "dev" };
    }
    if (answer.public?.asset_id) return { status: answer.status, mode: "mux", already: true };
    const copy = await provider.createPublicCopy({ assetId: sub.mux.asset_id, answerId: answer.id, overlayUrl: overlayUrlFor(appUrl, answer.brand_id) });
    await db.Answer.update(answer.id, { public: { provider: "mux", asset_id: copy.asset_id } });
    try {
      await provider.enableDownload({ assetId: sub.mux.asset_id });
    } catch (err) {
      console.warn("download rendition not requested", sub.id, err?.message);
    }
    return { status: "processing", mode: "mux" };
  } catch (err) {
    console.warn("public answer not made", answer.id, err?.message);
    try {
      await db.Answer.update(answer.id, { public: { ...(answer.public ?? {}), error: "copy_failed" } });
    } catch {
      // keep the original error
    }
    return { status: "processing", error: "copy_failed" };
  }
}

// mux_webhook: the public copy's events ("answer:<answer id>").
export async function applyAnswerEvent(db, event, target) {
  const answer = await getById(db.Answer, target.id);
  if (!answer) return { ignored: "no_answer" };
  const data = event?.data ?? {};
  if (answer.public?.asset_id && data.id && data.id !== answer.public.asset_id) return { ignored: "stale" };
  if (event.type === "video.asset.ready") {
    const pb = (Array.isArray(data.playback_ids) ? data.playback_ids : []).find((p) => p.policy === "public");
    if (!pb?.id) return { ignored: "no_playback" };
    if (answer.public?.playback_id === pb.id) return { duplicate: true };
    const track = (Array.isArray(data.tracks) ? data.tracks : []).find((t) => t.type === "text" && t.id);
    await db.Answer.update(answer.id, {
      status: answer.status === "processing" ? "ready" : answer.status,
      public: {
        ...(answer.public ?? {}),
        provider: "mux",
        asset_id: data.id ?? answer.public?.asset_id,
        playback_id: pb.id,
        thumbnail_url: `https://image.mux.com/${pb.id}/thumbnail.jpg?time=1`,
        // The HLS stream carries the captions too; this is the WebVTT file on its own.
        captions_url: track ? `https://stream.mux.com/${pb.id}/text/${track.id}.vtt` : null,
        error: null,
      },
    });
    return { updated: "answer_ready" };
  }
  if (event.type === "video.asset.errored") {
    await db.Answer.update(answer.id, { public: { ...(answer.public ?? {}), asset_id: null, error: "copy_failed" } });
    return { updated: "answer_failed" };
  }
  return { ignored: "event_type" };
}

async function audit(db, { actor, action, answer, before, after }) {
  try {
    await db.AuditLog.create({ actor_user_id: actor, action, target_kind: "Answer", target_id: answer.id, before, after });
  } catch (err) {
    console.error("audit write failed", action, answer.id, err?.message);
  }
}

// set_answer_status. Publishing puts the answer on the widget and its answer page and
// marks the question answered; withdrawing takes it off both.
// deps.onPublished(answer, question) runs after a publish (card 3: email the askers).
export async function setAnswerStatus(db, { answer, action, actor, now = new Date() }, deps = {}) {
  // A founder took it down (Phase 10): the brand can't put it back.
  if (action === "publish" && answer.removed_by_admin) return { error: "removed_by_creatory" };
  if (!NEXT[action]?.has(answer.status)) {
    const reason = answer.status === "processing" ? "not_ready" : `already_${answer.status}`;
    return { error: reason };
  }
  const status = action === "publish" ? "published" : "withdrawn";
  const patch = action === "publish"
    ? { status, placements: ["widget", "answer_page"], published_at: answer.published_at ?? now.toISOString() }
    : { status, placements: [] };
  const updated = await db.Answer.update(answer.id, patch);
  await audit(db, { actor, action: `answer.${status}`, answer, before: { status: answer.status }, after: { status } });
  if (action === "publish" && answer.question_id) {
    const q = await getById(db.BrandQuestion, answer.question_id);
    if (q && q.status !== "answered") await db.BrandQuestion.update(q.id, { status: "answered" });
    if (q && deps.onPublished) {
      try {
        await deps.onPublished({ ...answer, ...patch }, q);
      } catch (err) {
        console.warn("after-publish step failed", answer.id, err?.message);
      }
    }
  }
  return { answer: brandAnswerView({ ...answer, ...patch, ...(updated ?? {}) }) };
}

// What the brand's screens show about an answer.
export function brandAnswerView(a) {
  if (!a) return null;
  return {
    id: a.id,
    status: a.status,
    disclosure: a.disclosure ?? null,
    mode: a.public?.provider ?? null,
    note: a.public?.provider === "dev" ? DEV_NOTE : null,
    error: a.public?.error ?? null,
    poster: a.public?.thumbnail_url ?? null,
    published_at: a.published_at ?? null,
    can_publish: NEXT.publish.has(a.status) && !a.removed_by_admin,
    removed_by_creatory: !!a.removed_by_admin,
    can_withdraw: NEXT.withdraw.has(a.status),
    can_download: CAN_DOWNLOAD.has(a.status) && !a.removed_by_admin,
    totals: a.totals ?? { plays: 0, watch_ms: 0, add_to_cart: 0 },
  };
}

// get_download_url refuses (invalid_state, removed_by_creatory) when a founder took the
// answer down or refunded the video to the brand's wallet: the brand got its money back,
// so it doesn't keep the file.
export const downloadRemoved = (answer, sub) => !!answer?.removed_by_admin || sub?.money_state === "reversed";

// get_download_url: the clean file. Mux: the MP4 rendition of the original, signed for
// 5 minutes. Dev: the original Base44 file, which doesn't expire (noted to the brand).
export async function downloadLink({ provider, sub, now = new Date() }) {
  const expires_at = new Date(now.getTime() + DOWNLOAD_SECONDS * 1000).toISOString();
  if (provider.mode !== "mux" || sub.mux?.provider === "dev" || !sub.mux?.playback_id) {
    return sub.mux?.file_url ? { url: sub.mux.file_url, mode: "dev", expires_at: null, note: "Test mode: this link doesn't expire." } : null;
  }
  const url = await provider.downloadUrl({ playbackId: sub.mux.playback_id, policy: provider.signing === "signed" ? "signed" : "public", seconds: DOWNLOAD_SECONDS });
  return url ? { url, mode: "mux", expires_at } : null;
}
