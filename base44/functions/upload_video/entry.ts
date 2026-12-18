import { getUser, requireCreator } from "../../shared/access.ts";
import { marketContext, oldMarketOnLive } from "../../shared/market/guard.ts";
import { MAX_UPLOAD_BYTES } from "../../shared/media.ts";
import { loadMarket, nextId, now, saveMarket } from "../../shared/market/store.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";

// Marketplace video upload. multipart/form-data with a "file" field (any
// video/*, at most 50 MB). Stored in Base44 private storage; returns
// { video_ref }. list_submissions turns it into a short-lived video_url.
// Callers: a signed-in creator (the video is theirs), or off the live app a
// signed-out demo session (the video belongs to the demo creators). 10 an hour.
export default handle(
  async ({ req }) => {
    const caller = await getUser(req);
    // The old marketplace is closed on live (guard.ts): no uploads into it there.
    const closed = oldMarketOnLive("upload_video", marketContext(caller, req));
    if (closed?.error) throw closed.error;
    let owner;
    if (caller.is_signed_in) {
      await requireCreator(caller, { allowOnboarding: true });
      owner = caller.user_id;
    } else if (!marketContext(caller, req).isLive) {
      owner = "demo";
    } else {
      throw new ApiError("unauthorized", "Sign in to continue.");
    }
    // Each upload stores up to 50 MB and rewrites the marketplace: 10 an hour per
    // creator, or per IP for a signed-out demo session.
    await rateLimit(caller, { name: "upload_video", limit: 10, windowSeconds: 3600 });
    let form;
    try {
      form = await req.formData();
    } catch {
      throw new ApiError("invalid_input", "Choose a video file.", { field_errors: [{ field: "file", message: "Choose a video file." }] });
    }
    const file = form.get("file");
    if (!(file instanceof File) || !String(file.type).startsWith("video/") || file.size === 0) {
      throw new ApiError("invalid_input", "Choose a video file.", { field_errors: [{ field: "file", message: "Choose a video file." }] });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new ApiError("invalid_input", "The video must be at most 50 MB.", { field_errors: [{ field: "file", message: "The video must be at most 50 MB." }] });
    }
    const base44 = caller.base44;
    const { file_uri } = await base44.asServiceRole.integrations.Core.UploadPrivateFile({ file });
    const state = await loadMarket(base44, { seed: !marketContext(caller, req).isLive });
    const video_ref = nextId("video");
    state.db.videos.push({ id: video_ref, owner, file_uri, content_type: file.type, size_bytes: file.size, created_at: now() });
    await saveMarket(base44, state);
    return { video_ref };
  },
  { parseJson: false },
);
