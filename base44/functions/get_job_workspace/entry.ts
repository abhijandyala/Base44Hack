import { allowFields, getUser } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { handle } from "../../shared/response.ts";
import { videoProvider } from "../../shared/video.ts";
import { creatorForRead } from "../../shared/v1/creator-read.ts";
import { jobWorkspace } from "../../shared/v1/workspace.ts";

// The creator's workspace for one job: brief, shot list, their attempts with status and
// their own video, and other open questions for the same product. Only the caller's own
// submissions; another creator's are never read out.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id", "creator_id"]);
  const { creator } = await creatorForRead(caller, req, data.creator_id);
  return jobWorkspace({
    db: caller.base44.asServiceRole.entities,
    creator,
    posting_id: data.posting_id,
    provider: videoProvider(),
    isLive: marketContext(caller, req).isLive,
  });
});
