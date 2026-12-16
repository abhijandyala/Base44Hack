import { allowFields, getUser, requireCreator, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { introOut } from "../../shared/v1/creator-profile.ts";
import { promote } from "../../shared/v1/intro-video.ts";
import { appIdFrom, isAppFile } from "../../shared/v1/ownership-proof.ts";
import { checkDevFile } from "../../shared/video.ts";

const bad = (field, message, reason) => new ApiError("invalid_input", message, { reason, field_errors: [{ field, message }] });

// Dev video mode only: the browser uploaded the intro with UploadFile and confirms
// it here. The file must be this app's upload, a video, at most 100 MB. It's ready
// straight away and replaces the current intro. With Mux, mux_webhook does this.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "complete_video_upload", limit: 20, windowSeconds: 3600 });
  const data = allowFields(input, ["upload_id", "file_url"]);
  if (typeof data.upload_id !== "string" || !data.upload_id) throw bad("upload_id", "upload_id is required.");
  const profile = await requireCreator(caller, { allowOnboarding: true });
  const intro = profile.intro ?? { status: "none" };
  const pending = intro.pending;
  if (!pending || pending.upload_id !== data.upload_id) throw new ApiError("invalid_state", "That upload isn't open anymore. Start again.", { reason: "upload_not_open" });
  if (pending.provider !== "dev") throw new ApiError("invalid_state", "This upload finishes on its own.", { reason: "not_dev_mode" });
  if (Date.parse(pending.expires_at ?? "") < Date.now()) throw new ApiError("invalid_state", "That upload expired. Start again.", { reason: "upload_expired" });

  const check = await checkDevFile(data.file_url, appIdFrom(req), { isAppFile });
  if (!check.ok) {
    const msg = check.reason === "too_big" ? "Videos can be up to 100 MB." : check.reason === "not_video" ? "That file isn't a video." : "Upload the video here first.";
    throw bad("file_url", msg, check.reason);
  }
  const next = promote(pending, { file_url: data.file_url, playback_policy: "public" });
  await caller.base44.asServiceRole.entities.CreatorProfile.update(profile.id, { intro: next });
  return { intro: introOut(next) };
});
