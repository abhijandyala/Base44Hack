import { getUser, requireAdmin } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { pendingProofs } from "../../shared/v1/admin.ts";

// Founders only: ownership proofs a person has to check (needs_admin), plus any still
// "pending" after 15 minutes (a check that never came back). Oldest first. The admin
// page's Ownership tab (admin_list_queue queue "ownership") uses the same list.
export default handle(async ({ req }) => {
  const caller = requireAdmin(await getUser(req));
  const db = caller.base44.asServiceRole.entities;
  return { items: (await pendingProofs(db)).slice(0, 200) };
});
