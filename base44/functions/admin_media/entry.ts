import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { MAX_UPLOAD_BYTES } from "../../shared/media.ts";
import { ApiError, handle } from "../../shared/response.ts";

// Admin-only media helper for demo content.
//   JSON { action: "generate_image", prompt } -> { url }
//   multipart { file (video/*), slug }        -> replaces that published answer's clip
export default handle(
  async ({ req }) => {
    const caller = requireAdmin(await getCaller(req));
    const sr = caller.base44.asServiceRole;
    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      const slug = String(form.get("slug") ?? "");
      if (!(file instanceof File) || !String(file.type).startsWith("video/") || file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
        throw new ApiError("invalid_input", "Choose a video file up to 50 MB.");
      }
      const answers = await sr.entities.PublishedAnswer.filter({ slug }, "-published_at", 5);
      if (!answers.length) throw new ApiError("not_found", "No answer with that slug.");
      const { file_uri } = await sr.integrations.Core.UploadPrivateFile({ file });
      for (const a of answers) await sr.entities.PublishedAnswer.update(a.id, { public_video_ref: file_uri });
      return { updated: answers.length };
    }
    const input = await req.json().catch(() => ({}));
    if (input.action !== "generate_image" || typeof input.prompt !== "string" || !input.prompt.trim()) {
      throw new ApiError("invalid_input", "Send { action: 'generate_image', prompt }.");
    }
    const r = await sr.integrations.Core.GenerateImage({ prompt: input.prompt.slice(0, 2000) });
    return { url: r?.url ?? null };
  },
  { parseJson: false },
);
