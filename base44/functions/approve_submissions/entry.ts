import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { appUrlFrom, notify } from "../../shared/v1/notify.ts";
import { makePublicAnswer } from "../../shared/v1/answers.ts";
import { videoProvider } from "../../shared/video.ts";
import { postingForMember } from "../../shared/v1/posting-access.ts";
import { approveMany } from "../../shared/v1/review.ts";
import { creatorUsersOf, isLiveApp, refuseOwnBrand } from "../../shared/v1/admin.ts";
import { NEEDS, requireAccepted } from "../../shared/v1/legal.ts";

// Bulk approve for a brand admin. Refused unless expected_total_cents matches what the
// videos cost (price + fee each), so the brand always confirms the exact total.
// On the live app a brand can't approve a video by one of its own team (own_brand).
// Approving pays the creator from the brand's wallet, so the caller must have accepted the
// current terms and this brand's brand agreement (Phase 10 card 5): else terms_outdated.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  requireSignedIn(caller);
  const data = allowFields(input, ["posting_id", "submission_ids", "license_version", "expected_total_cents"]);
  if (!Number.isInteger(data.expected_total_cents) || data.expected_total_cents < 0) {
    throw new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field: "expected_total_cents", message: "Send the total you were shown, in cents." }] });
  }
  await rateLimit(caller, { name: "approve_submissions", limit: 20, windowSeconds: 60 });
  const { posting } = await postingForMember(caller, data.posting_id, "admin");
  const db = caller.base44.asServiceRole.entities;
  await requireAccepted(db, caller, NEEDS.spend, { brand_id: posting.brand_id });
  if (isLiveApp(req) && Array.isArray(data.submission_ids) && data.submission_ids.length <= 50) {
    await refuseOwnBrand(db, { brand_id: posting.brand_id, user_ids: await creatorUsersOf(db, data.submission_ids), live: true });
  }
  const app_url = appUrlFrom(req);
  return approveMany(db, { posting, ids: data.submission_ids, actor: caller.user_id, license_version: data.license_version, expected_total_cents: data.expected_total_cents }, {
    railway: callRailway,
    notify: (n) => notify(caller, { ...n, app_url }),
    publicAnswer: (answer, sub) => makePublicAnswer({ db, provider: videoProvider(), answer, sub, appUrl: app_url }),
  });
});
