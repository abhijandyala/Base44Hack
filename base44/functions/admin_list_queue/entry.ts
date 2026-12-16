import { allowFields, getUser, requireAdmin } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { listQueue } from "../../shared/v1/admin.ts";
import { submissionPlayback } from "../../shared/v1/previews.ts";
import { videoProvider } from "../../shared/video.ts";

// Founders only (Phase 10): one admin queue per call, a page of 25, plus the counts for
// the tabs. Queues: checks_needing_review, ownership, reports, disputes, payout_holds,
// and people (a lookup by email or id: { queue: "people", q }).
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["queue", "cursor", "q"]);
  const db = caller.base44.asServiceRole.entities;
  let provider = null;
  return listQueue(db, data, {
    railway: callRailway,
    playback: (sub) => submissionPlayback((provider ??= videoProvider()), sub, { forBrand: false }),
  });
});
