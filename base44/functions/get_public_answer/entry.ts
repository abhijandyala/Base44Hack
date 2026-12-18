import { createClientFromRequest } from "npm:@base44/sdk";
import { clientIp } from "../../shared/access.ts";
import { PUBLIC_URL_SECONDS } from "../../shared/media.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle, isString, maxLength, required, validate } from "../../shared/response.ts";
import { publicAnswerView } from "../../shared/views.ts";

// PUBLIC (no sign-in). The answer page for one slug.
//   { slug } -> { answer: public answer view, with a 15-minute signed video_url }
// Published answers only: a withdrawn or unknown slug is not_found. Reads
// with the service role, then returns only the allowlisted public fields.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// 120 a minute per IP.
export default handle(async ({ req, input }) => {
  await rateLimit({ ip: clientIp(req) }, { name: "get_public_answer", limit: 120, windowSeconds: 60, by: "ip" });
  validate(input, { slug: [required(), isString(), maxLength(200)] });
  if (!SLUG.test(input.slug)) {
    throw new ApiError("invalid_input", "Some fields are not valid.", {
      field_errors: [{ field: "slug", message: "slug must be lowercase letters, digits and dashes" }],
    });
  }

  const base44 = createClientFromRequest(req);
  const [answer] = await base44.asServiceRole.entities.PublishedAnswer.filter({ slug: input.slug, status: "published" }, "-published_at", 1);
  if (!answer) throw new ApiError("not_found", "This answer isn't available.");

  let video_url = null;
  try {
    const signed = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
      file_uri: answer.public_video_ref,
      expires_in: PUBLIC_URL_SECONDS,
    });
    video_url = signed?.signed_url ?? null;
  } catch (error) {
    console.error("public signed url failed", error?.message);
  }

  return { answer: { ...publicAnswerView(answer), video_url } };
});
