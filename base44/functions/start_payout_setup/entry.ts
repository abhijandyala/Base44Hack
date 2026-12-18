import { getUser, requireCreator } from "../../shared/access.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { callRailway, RailwayCallError } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { siteReturnUrl } from "../../shared/v1/wallet.ts";

// A creator sets up (or manages) payouts (Phase 8 card 4). Railway answers with a Stripe
// Express onboarding link, the Express dashboard once payouts are on, or, while Stripe
// isn't connected (never on the live app), a simulated account that is ready at once and
// a link straight back. Base44 holds no Stripe key.
export default handle(async ({ req }) => {
  const caller = await getUser(req);
  const creator = await requireCreator(caller);
  await rateLimit(caller, { name: "start_payout_setup", limit: 20, windowSeconds: 3600 });
  const back = siteReturnUrl(req, "/creator");
  let answer;
  try {
    answer = await callRailway(`/v1/creators/${creator.id}/onboarding-link`, {
      user_id: caller.user_id,
      email: caller.email ?? null,
      return_url: back,
      refresh_url: `${back}?payouts=setup`,
    }, { timeoutMs: 30_000 });
  } catch (error) {
    if (error instanceof RailwayCallError) {
      if (error.code === "invalid_state") throw new ApiError("invalid_state", "Payouts can't be set up for this account right now. Contact support.", { reason: error.reason ?? undefined });
      console.warn("start_payout_setup: Railway answered", error.status, error.reason ?? "");
      throw new ApiError("temporary_failure", "Payouts aren't available right now. Try again.", { reason: error.reason ?? "railway_error" });
    }
    if (error instanceof Error && error.message.endsWith("is not set")) {
      throw new ApiError("temporary_failure", "Payouts aren't set up here yet.", { reason: "railway_not_connected" });
    }
    throw error;
  }
  const out = answer?.data ?? answer;
  await caller.base44.asServiceRole.entities.AuditLog.create({
    actor_user_id: caller.user_id,
    action: "payouts.setup_link",
    target_kind: "creator",
    target_id: creator.id,
    after: { mode: out.mode, payout_status: out.payout_status },
  });
  return { onboarding_url: out.onboarding_url, mode: out.mode, payout_status: out.payout_status };
});
