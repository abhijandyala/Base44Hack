import { allowFields, getById, getUser, isRecordId, requireSignedIn } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { liveSubmissionFor, myItem } from "../../shared/v1/creator-profile.ts";

// Removes one of the caller's own items from My stuff. The row is kept with
// removed_at set (past submissions point at it) and stops counting everywhere.
// Refused while a live submission uses it.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  await rateLimit(caller, { name: "remove_owned_item", limit: 120, windowSeconds: 3600 });
  const data = allowFields(input, ["ownership_id"]);
  const { db, item } = await myItem(caller, data.ownership_id, { isRecordId, getById, ApiError });
  if (await liveSubmissionFor(db, item.id)) throw new ApiError("invalid_state", "A video you sent uses this item. You can remove it once that's finished.", { reason: "in_use" });
  await db.Ownership.update(item.id, { removed_at: new Date().toISOString() });
  return { ok: true };
});
