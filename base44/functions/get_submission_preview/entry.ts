import { allowFields, getById, getUser, isRecordId, requireBrandMember, requireSignedIn } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { videoProvider } from "../../shared/video.ts";
import { BRAND_CAN_WATCH, submissionPlayback } from "../../shared/v1/previews.ts";

// A brand teammate watches a submitted video before picking it: the watermarked copy
// with a 1-hour signed token when Mux is on; in dev mode the file under a "Preview"
// label (not real protection). Another brand's video answers not_found.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  requireSignedIn(caller);
  const data = allowFields(input, ["submission_id"]);
  const notFound = () => new ApiError("not_found", "That video doesn't exist.");
  if (!isRecordId(data.submission_id)) throw notFound();
  const db = caller.base44.asServiceRole.entities;
  const sub = await getById(db.Submission, data.submission_id);
  if (!sub || sub.is_demo) throw notFound();
  try {
    await requireBrandMember(caller, sub.brand_id);
  } catch (error) {
    if (error?.code === "forbidden" && !error.extras?.reason) throw notFound();
    throw error;
  }
  if (!BRAND_CAN_WATCH.has(sub.status)) throw new ApiError("invalid_state", "This video isn't ready to watch yet.", { reason: "not_ready" });
  const playback = await submissionPlayback(videoProvider(), sub, { forBrand: true });
  if (!playback) throw new ApiError("invalid_state", "This video has no file to play.", { reason: "no_file" });
  const [posting, creator] = await Promise.all([getById(db.Posting, sub.posting_id), getById(db.CreatorProfile, sub.creator_id)]);
  return {
    submission_id: sub.id,
    status: sub.status,
    attempt: sub.attempt ?? 1,
    sent_at: sub.sent_at ?? null,
    // Whether the automatic checks covered everything (never a score).
    human_needed: !!sub.check?.human_needed,
    posting: posting ? { id: posting.id, question_text: posting.question_text ?? posting.title ?? "" } : null,
    creator: creator ? { id: creator.id, first_name: creator.first_name ?? creator.display_name ?? "A creator", photo_url: creator.photo_url ?? null } : null,
    playback,
  };
});
