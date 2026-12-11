import { createClientFromRequest } from "npm:@base44/sdk";
import { MAX_UPLOAD_BYTES } from "../../shared/media.ts";
import { loadMarket, nextId, now, saveMarket } from "../../shared/market/store.ts";
import { ApiError, handle } from "../../shared/response.ts";

// Marketplace video upload. multipart/form-data with a "file" field (any
// video/*, at most 50 MB). Stored in Base44 private storage; returns
// { video_ref }. list_submissions turns it into a short-lived video_url.
export default handle(
  async ({ req }) => {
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
    const base44 = createClientFromRequest(req);
    const { file_uri } = await base44.asServiceRole.integrations.Core.UploadPrivateFile({ file });
    const state = await loadMarket(base44);
    const video_ref = nextId("video");
    state.db.videos.push({ id: video_ref, file_uri, content_type: file.type, size_bytes: file.size, created_at: now() });
    await saveMarket(base44, state);
    return { video_ref };
  },
  { parseJson: false },
);
