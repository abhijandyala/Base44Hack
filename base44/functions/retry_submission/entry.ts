import { allowFields, getUser, requireCreator, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { retrySubmissionUnlessBlocked } from "../../shared/v1/block-guards.ts";
import { videoProvider } from "../../shared/video.ts";

// Sends a new video for a job after a failed check or a change request: attempt n+1
// in the same spot. Answers like create_video_upload. A brand in a block with the creator
// (either side, Phase 10) answers invalid_state:blocked and gets no new attempt.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "create_video_upload", limit: 20, windowSeconds: 3600 });
  const data = allowFields(input, ["submission_id", "duration_s"]);
  const profile = await requireCreator(caller);
  return await retrySubmissionUnlessBlocked({ db: caller.base44.asServiceRole.entities, profile, input: data, provider: videoProvider(), railway: callRailway, corsOrigin: req.headers.get("origin") });
});
