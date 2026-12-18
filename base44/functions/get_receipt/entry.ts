import { allowFields, getUser } from "../../shared/access.ts";
import { callRailway, RailwayCallError } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { railwayMoneyError } from "../../shared/v1/wallet.ts";

// A receipt for one top-up (Phase 8 card 5): Creatory's own record (amount, method, date,
// test money or not) and Stripe's receipt page when Stripe took the payment. Any member
// of the brand can read it; other brands' top-ups are not found.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "transaction_id"]);
  if (typeof data.transaction_id !== "string" || !/^[0-9]{1,18}$/.test(data.transaction_id)) {
    throw new ApiError("invalid_input", "That isn't a receipt.", { field_errors: [{ field: "transaction_id", message: "Pick a top-up." }] });
  }
  const { brand, demo } = await brandForRead(caller, req, data.brand_id);
  if (demo) throw new ApiError("not_found", "Demo brands have no receipts.");
  let answer;
  try {
    answer = await callRailway("/v1/receipts", { brand_id: brand.id, transaction_id: data.transaction_id });
  } catch (error) {
    if (error instanceof RailwayCallError && error.status === 404) throw new ApiError("not_found", "No receipt for that.");
    throw railwayMoneyError(error, "get_receipt");
  }
  const r = answer?.data ?? answer;
  return {
    brand: { id: brand.id, name: brand.name },
    transaction_id: r.transaction_id,
    topup_id: r.topup_id,
    amount_cents: r.amount_cents,
    method: r.method,
    test: Boolean(r.test),
    paid_at: r.paid_at,
    receipt_url: r.stripe_receipt_url ?? null,
  };
});
