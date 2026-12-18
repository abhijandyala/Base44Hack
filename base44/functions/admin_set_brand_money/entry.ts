import { allowFields, getById, getUser, requireAdmin } from "../../shared/access.ts";
import { handle } from "../../shared/response.ts";
import { setBrandMoney } from "../../shared/v1/admin.ts";

// Founders only (Phase 10): the pilot allowlist. Only approved brands can add real money
// (card or bank) to their wallet; create_topup checks Brand.money_approved.
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getUser(req));
  const data = allowFields(input, ["brand_id", "approved", "note"]);
  const db = caller.base44.asServiceRole.entities;
  const brand = await getById(db.Brand, data.brand_id);
  return setBrandMoney(db, { brand, approved: data.approved, note: data.note, actor: caller.user_id });
});
