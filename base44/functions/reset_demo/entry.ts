import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { handle } from "../../shared/response.ts";
import { assertNotLive, resetDemo } from "../../shared/v1/demo-world.ts";

// Admin-only, staging and localhost only (refuses on the live app).
// Deletes every v1 demo row (is_demo: true) and the daily stats of demo answers.
// Real rows are never touched. The old marketplace (MarketRecord) is left as is;
// seed_marketplace { reset: true } reloads that.
export default handle(async ({ req }) => {
  assertNotLive(req);
  const caller = requireAdmin(await getCaller(req));
  return { deleted: await resetDemo(caller.base44.asServiceRole.entities) };
});
