import { allowFields, getUser } from "../../shared/access.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { creatorForRead } from "../../shared/v1/creator-read.ts";
import { myJobs, TABS } from "../../shared/v1/my-jobs.ts";

const invalid = (field, message) => new ApiError("invalid_input", "Some fields are not valid.", { field_errors: [{ field, message }] });

// My jobs: the caller's latest video on each job, as Active / Approved / Closed.
// Only the caller's own; the demo creator ids work off live only (read-only).
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["creator_id", "tab", "cursor"]);
  const tab = data.tab ?? "active";
  if (!TABS.includes(tab)) throw invalid("tab", `tab must be one of ${TABS.join(", ")}.`);
  const cursor = data.cursor === undefined ? 0 : Number(data.cursor);
  if (!Number.isInteger(cursor) || cursor < 0) throw invalid("cursor", "Bad cursor.");
  const { creator } = await creatorForRead(caller, req, data.creator_id);
  return myJobs(caller.base44.asServiceRole.entities, creator, { tab, cursor });
});
