import { allowFields, getById, getUser, isRecordId, requireBrandMember, requireSignedIn } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { videoProvider } from "../../shared/video.ts";
import { BRAND_CAN_WATCH, submissionPlayback } from "../../shared/v1/previews.ts";
import { reviewView } from "../../shared/v1/review.ts";

// One video in the brand's review mode (Phase 5 card 5, grown in Phase 6 card 2): the
// watermarked preview (a 1-hour signed token with Mux; in dev mode the file under a
// "Preview" label), the check list with evidence, the brief, the creator's fit and what
// was decided. Another brand's video answers not_found. Seeded demo videos open
// read-only off live, so localhost and staging can show the screen.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["submission_id"]);
  // Signed out, anything but a readable demo video is unauthorized (a real id and a
  // made-up one answer alike).
  const notFound = () => {
    requireSignedIn(caller);
    return new ApiError("not_found", "That video doesn't exist.");
  };
  if (!isRecordId(data.submission_id)) throw notFound();
  const db = caller.base44.asServiceRole.entities;
  const sub = await getById(db.Submission, data.submission_id);
  if (!sub) throw notFound();
  let role = "member";
  const readOnly = !!sub.is_demo;
  if (readOnly) {
    if (marketContext(caller, req).isLive) throw notFound();
  } else {
    requireSignedIn(caller);
    try {
      role = (await requireBrandMember(caller, sub.brand_id)).member?.role ?? "member";
    } catch (error) {
      if (error?.code === "forbidden" && !error.extras?.reason) throw notFound();
      throw error;
    }
  }
  if (!BRAND_CAN_WATCH.has(sub.status)) throw new ApiError("invalid_state", "This video isn't ready to watch yet.", { reason: "not_ready" });
  const posting = await getById(db.Posting, sub.posting_id);
  if (!posting) throw notFound();
  const playback = await submissionPlayback(videoProvider(), sub, { forBrand: true }).catch(() => null);
  return reviewView(db, { sub, posting, playback, role, readOnly });
});
