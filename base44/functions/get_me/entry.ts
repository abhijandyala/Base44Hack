import { getUser, requireSignedIn } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { legalStatus } from "../../shared/v1/legal.ts";
import { loadMe } from "../../shared/v1/me.ts";

// The first call after sign-in: who the caller is, their brands and creator
// profile, and unread counts. Drives which side the app opens.
// legal (Phase 10 card 5): the current DRAFT versions and which the caller has accepted, so
// the app can show the one-time terms prompt and the top-up and upload acceptance.
export default handle(async ({ req }) => {
  const caller = requireSignedIn(await getUser(req));
  const db = caller.base44.asServiceRole.entities;
  const me = await loadMe(db, caller);
  return { ...me, legal: await legalStatus(db, caller, me.brands) };
});
