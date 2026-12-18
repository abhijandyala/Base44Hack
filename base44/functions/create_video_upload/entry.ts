import { allowFields, getById, getUser, requireCreator, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { isLiveApp, refuseOwnBrand } from "../../shared/v1/admin.ts";
import { startSubmissionUnlessBlocked } from "../../shared/v1/block-guards.ts";
import { pendingFor } from "../../shared/v1/intro-video.ts";
import { NEEDS, requireAccepted } from "../../shared/v1/legal.ts";
import { callRailway } from "../../shared/railway.ts";
import { durationOk, passthroughFor, videoProvider } from "../../shared/video.ts";

const bad = (field, message, reason) => new ApiError("invalid_input", message, { reason, field_errors: [{ field, message }] });
const dim = (v) => (v === undefined || v === null ? null : Number.isInteger(v) && v > 0 && v <= 10000 ? v : NaN);

// Starts a video upload: purpose "intro" (10-20 s, upright) or "submission" (Phase 5,
// 10-60 s, see shared/v1/submissions.ts). Mux mode
// returns a one-time upload_url the phone PUTs the file to; dev mode returns no URL,
// and the browser uploads with UploadFile and calls complete_video_upload. The
// current intro stays on the profile until the new one is ready.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "create_video_upload", limit: 20, windowSeconds: 3600 });
  const data = allowFields(input, ["purpose", "duration_s", "width", "height", "posting_id", "ownership_id"]);
  if (data.purpose === "submission") {
    // Applying with a video (Phase 5): takes a spot, the upload must arrive within 24 h.
    const profile = await requireCreator(caller);
    const db = caller.base44.asServiceRole.entities;
    // The current terms and creator agreement first (Phase 10 card 5): else terms_outdated.
    await requireAccepted(db, caller, NEEDS.submission);
    const posting = await getById(db.Posting, data.posting_id);
    // On the live app nobody films for a brand they're on the team of (staging allows it for testing).
    if (posting && isLiveApp(req)) await refuseOwnBrand(db, { brand_id: posting.brand_id, user_ids: [caller.user_id], live: true });
    // Nor for a brand they're in a block with, either side (Phase 10), checked before a
    // spot is taken or an upload resumed. Drafts stay not_found.
    return await startSubmissionUnlessBlocked({
      db,
      profile,
      input: data,
      provider: videoProvider(),
      railway: callRailway,
      corsOrigin: req.headers.get("origin"),
    });
  }
  if (data.purpose !== "intro") throw bad("purpose", "purpose must be intro or submission.");
  if (!durationOk("intro", data.duration_s)) throw bad("duration_s", "Your intro needs to be 10 to 20 seconds.", "wrong_length");
  const width = dim(data.width);
  const height = dim(data.height);
  if (Number.isNaN(width) || Number.isNaN(height)) throw bad("width", "width and height must be whole pixels.");
  if (width && height && width > height) throw bad("height", "Record it upright, in portrait.", "not_vertical");

  const profile = await requireCreator(caller, { allowOnboarding: true });
  const provider = videoProvider();
  let up;
  try {
    up = await provider.createUpload({ purpose: "intro", passthrough: passthroughFor("intro", profile.id), corsOrigin: req.headers.get("origin") });
  } catch {
    throw new ApiError("temporary_failure", "We couldn't start the upload. Try again in a minute.");
  }
  const intro = profile.intro ?? { status: "none" };
  await caller.base44.asServiceRole.entities.CreatorProfile.update(profile.id, {
    intro: { ...intro, pending: pendingFor(up, { duration_s: data.duration_s, width, height }) },
  });
  return { mode: up.mode, upload_id: up.upload_id, upload_url: up.upload_url, max_bytes: up.max_bytes, expires_at: up.expires_at };
});
