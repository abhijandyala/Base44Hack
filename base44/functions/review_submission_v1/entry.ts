import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { makePublicAnswer } from "../../shared/v1/answers.ts";
import { videoProvider } from "../../shared/video.ts";
import { postingForMember } from "../../shared/v1/posting-access.ts";
import { reviewOne } from "../../shared/v1/review.ts";

// A brand decides on one Ready video: approve (needs the license version it was shown;
// admins and owners), decline (a reason from the fixed list) or ask for one change tied
// to a brief item. Another brand's video answers not_found; demo videos can't be decided.
// The old marketplace review_submission stays until Phase 6 card 6 retires it.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  requireSignedIn(caller);
  const data = allowFields(input, ["submission_id", "action", "reason_code", "note", "brief_item", "license_version"]);
  const notFound = () => new ApiError("not_found", "That video doesn't exist.");
  if (!isRecordId(data.submission_id)) throw notFound();
  await rateLimit(caller, { name: "review_submission", limit: 120, windowSeconds: 60 });
  const db = caller.base44.asServiceRole.entities;
  const sub = await getById(db.Submission, data.submission_id);
  if (!sub || sub.is_demo) throw notFound();
  const minRole = data.action === "approve" ? "admin" : "member";
  const { posting } = await postingForMember(caller, sub.posting_id, minRole);
  if (posting.id !== sub.posting_id || posting.brand_id !== sub.brand_id) throw notFound();
  const app_url = appUrlFrom(req);
  return reviewOne(db, { sub, posting, actor: caller.user_id, ...data }, {
    railway: callRailway,
    notify: (n) => notify(caller, { ...n, app_url }),
    publicAnswer: (answer, sub) => makePublicAnswer({ db, provider: videoProvider(), answer, sub, appUrl: app_url }),
  });
});
