import { allowFields, getUser, requireAdmin } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { moneyAction } from "../../shared/v1/admin.ts";

// Founders only (Phase 10): the Money tab.
//   { action: "overview" }                                  switches, holds, failed and stuck payouts,
//                                                           reservations on postings that aren't live, refunds, last check
//   { action: "run_check" }                                 the money check, now
//   { action: "set_switch", key, paused, reason }           pause or resume all payouts or top-ups
//   { action: "refund_to_card", brand_id, amount_cents, reason, idempotency_key? }
//                                                           send one key per confirm dialog; without one the key comes
//                                                           from brand, amount, reason and the day, so a retry never refunds twice
//   { action: "give_back", posting_id }                     release what a draft or finished posting still holds
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["action", "key", "paused", "reason", "brand_id", "amount_cents", "idempotency_key", "posting_id"]);
  const db = caller.base44.asServiceRole.entities;
  return moneyAction(db, data, { actor: caller.user_id, railway: callRailway });
});
