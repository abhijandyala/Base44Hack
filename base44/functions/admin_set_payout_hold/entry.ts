import { allowFields, getById, getUser, requireAdmin } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { setPayoutHold } from "../../shared/v1/admin.ts";

// Founders only (Phase 10): hold or release one creator's payouts. Railway keeps the
// hold (payout_holds); the creator's payout_status copy follows.
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["creator_id", "hold", "reason"]);
  const db = caller.base44.asServiceRole.entities;
  const profile = await getById(db.CreatorProfile, data.creator_id);
  return setPayoutHold(db, { profile, hold: data.hold, reason: data.reason, actor: caller.user_id }, { railway: callRailway });
});
