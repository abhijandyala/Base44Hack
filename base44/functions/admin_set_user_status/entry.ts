import { allowFields, getUser, requireAdmin } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { setUserStatus } from "../../shared/v1/admin.ts";

// Founders only (Phase 10): suspend or unsuspend a person everywhere: their creator
// profiles (payouts held), brand memberships, and brands they were the only owner of.
// Unsuspending undoes only what suspending marked; payout holds stay. A note is required,
// and nobody can suspend themselves.
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["user_id", "status", "note"]);
  const db = caller.base44.asServiceRole.entities;
  return setUserStatus(db, { user_id: data.user_id, status: data.status, note: data.note, actor: caller.user_id }, { railway: callRailway });
});
