import { getUser, requireSignedIn } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { loadMe } from "../../shared/v1/me.ts";

// The first call after sign-in: who the caller is, their brands and creator
// profile, and unread counts. Drives which side the app opens.
export default handle(async ({ req }) => {
  const caller = requireSignedIn(await getUser(req));
  return loadMe(caller.base44.asServiceRole.entities, caller);
});
