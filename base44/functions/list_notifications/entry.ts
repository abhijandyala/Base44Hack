import { allowFields, getUser, requireSignedIn } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { listNotifications } from "../../shared/v1/inbox.ts";

// The caller's inbox, newest first. In: { unread_only?, cursor?, limit? }.
export default handle(async ({ req, input }) => {
  const caller = requireSignedIn(await getUser(req));
  const query = allowFields(input, ["unread_only", "cursor", "limit"]);
  return listNotifications(caller.base44.asServiceRole.entities, caller.user_id, query);
});
