import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { markNotificationsRead } from "../../shared/v1/inbox.ts";

// Marks some or all of the caller's notifications read. In: { ids?: string[], all?: true }.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  return markNotificationsRead(caller.base44.asServiceRole.entities, caller.user_id, allowFields(input, ["ids", "all"]));
});
