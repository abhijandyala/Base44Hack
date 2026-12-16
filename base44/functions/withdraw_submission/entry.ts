import { allowFields, getUser, requireCreator, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { withdrawSubmission } from "../../shared/v1/submissions.ts";

// The creator gives up a job: the video is withdrawn and the spot freed. Not once approved.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "withdraw_submission", limit: 30, windowSeconds: 3600 });
  const data = allowFields(input, ["submission_id"]);
  const profile = await requireCreator(caller);
  return await withdrawSubmission({ db: caller.base44.asServiceRole.entities, profile, input: data, railway: callRailway });
});
