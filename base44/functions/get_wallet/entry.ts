import { allowFields, getUser } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { railwayMoneyError } from "../../shared/v1/wallet.ts";

// A brand's wallet (Phase 8 card 2): money available, money set aside per posting, recent
// money movements, top-ups still on their way, and which ways to add money work here
// (stripe: bank or card; simulated: test money; unavailable: none). Read from Railway's
// ledger each time. Any team member can read it; demo brands (localhost and staging) too.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id"]);
  const { brand, demo } = await brandForRead(caller, req, data.brand_id);
  let answer;
  try {
    answer = await callRailway("/v1/wallet", { brand_id: brand.id });
  } catch (error) {
    throw railwayMoneyError(error, "get_wallet");
  }
  const w = answer?.data ?? answer;
  const role = demo ? null : (await caller.base44.asServiceRole.entities.BrandMember.filter({ brand_id: brand.id, user_id: caller.user_id, status: "active" }))[0]?.role ?? null;
  return {
    brand: { id: brand.id, name: brand.name },
    available_cents: w.available_cents,
    reserved_cents: w.reserved_cents,
    by_posting: w.by_posting,
    transactions: w.transactions,
    pending_topups: w.pending_topups,
    mode: w.mode,
    methods: w.mode === "simulated" && !demo ? ["test"] : demo ? [] : w.methods,
    limits: w.limits,
    test_money: w.mode === "simulated",
    can_add_money: !demo && (role === "admin" || role === "owner"),
    demo: Boolean(demo),
  };
});
