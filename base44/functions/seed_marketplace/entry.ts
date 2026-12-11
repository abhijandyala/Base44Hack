import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { seedMarket } from "../../shared/market/store.ts";
import { handle, isBoolean, validate } from "../../shared/response.ts";

// Admin-only. { reset?: true } deletes every marketplace record and reloads the
// frontend fixtures. Without reset it only seeds an empty marketplace.
export default handle(async ({ req, input }) => {
  const caller = requireAdmin(await getCaller(req));
  validate(input, { reset: [isBoolean()] });
  const existing = await caller.base44.asServiceRole.entities.MarketRecord.list("created_date", 1);
  if (existing.length && input.reset !== true) return { seeded: 0, note: "Marketplace already has data; pass reset: true to reload the fixtures." };
  return { seeded: await seedMarket(caller.base44, { reset: input.reset === true }) };
});
