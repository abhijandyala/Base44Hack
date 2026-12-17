import { allowFields, getUser, requireBrandMember } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { assertMoneyApproved } from "../../shared/v1/admin.ts";
import { NEEDS, requireAccepted } from "../../shared/v1/legal.ts";
import { railwayMoneyError, topupInput, walletReturnUrl } from "../../shared/v1/wallet.ts";

// A brand admin adds money to the brand's wallet (Phase 8 card 2).
// method ach or card: Railway opens a Stripe Checkout session and the money arrives when
// Stripe confirms it (webhook → ledger). method test: simulated money, credited at once,
// only while Stripe isn't connected and never on the live app. Base44 holds no Stripe key.
// Card and ACH only for brands a founder approved for the pilot (Brand.money_approved,
// Phase 10); test money isn't gated.
// Every top-up needs the caller to have accepted the current terms and this brand's brand
// agreement (Phase 10 card 5): otherwise invalid_input:terms_outdated.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "amount_cents", "method"]);
  const { brand } = await requireBrandMember(caller, data.brand_id, "admin");
  const topup = topupInput(data, req);
  await requireAccepted(caller.base44.asServiceRole.entities, caller, NEEDS.topup, { brand_id: brand.id });
  assertMoneyApproved(brand, topup.method);
  await rateLimit(caller, { name: "create_topup", limit: 20, windowSeconds: 3600 });

  let answer;
  try {
    answer = await callRailway("/v1/topups", {
      brand_id: brand.id,
      ...topup,
      return_url: walletReturnUrl(req),
      requested_by: caller.user_id,
    }, { timeoutMs: 30_000 });
  } catch (error) {
    throw railwayMoneyError(error, "create_topup");
  }
  const out = answer?.data ?? answer;
  await caller.base44.asServiceRole.entities.AuditLog.create({
    actor_user_id: caller.user_id,
    action: "wallet.topup",
    target_kind: "brand",
    target_id: brand.id,
    after: { topup_id: out.topup_id, amount_cents: topup.amount_cents, method: topup.method, mode: out.mode, status: out.status },
  });
  return {
    topup_id: out.topup_id,
    mode: out.mode,
    status: out.status,
    checkout_url: out.checkout_url ?? null,
    wallet: out.wallet ?? null,
  };
});
