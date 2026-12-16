import { allowFields, getUser, requireCreator, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { pendingFor } from "../../shared/v1/intro-video.ts";
import { durationOk, passthroughFor, videoProvider } from "../../shared/video.ts";

const bad = (field, message, reason) => new ApiError("invalid_input", message, { reason, field_errors: [{ field, message }] });
const dim = (v) => (v === undefined || v === null ? null : Number.isInteger(v) && v > 0 && v <= 10000 ? v : NaN);

// Starts a video upload. Phase 4: purpose "intro" (10-20 s, upright). Mux mode
// returns a one-time upload_url the phone PUTs the file to; dev mode returns no URL,
// and the browser uploads with UploadFile and calls complete_video_upload. The
// current intro stays on the profile until the new one is ready.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "create_video_upload", limit: 20, windowSeconds: 3600 });
  const data = allowFields(input, ["purpose", "duration_s", "width", "height", "posting_id", "ownership_id"]);
  if (data.purpose === "submission") throw new ApiError("invalid_input", "Applying with a video isn't open yet.", { reason: "not_available_yet" });
  if (data.purpose !== "intro") throw bad("purpose", "purpose must be intro.");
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
