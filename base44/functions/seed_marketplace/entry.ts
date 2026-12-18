import { getCaller, requireAdmin } from "../../shared/auth.ts";
import { seedMarket } from "../../shared/market/store.ts";
import { handle, isBoolean, validate } from "../../shared/response.ts";
import { assertNotLive, countDemoRows, resetDemo, seedDemoWorld } from "../../shared/v1/demo-world.ts";

// Admin-only, staging and localhost only (refuses on the live app).
// Fills the old marketplace (MarketRecord) and the v1 tables with the same demo
// world: 6 brands, 10 postings, 12 creators, ownerships, submissions in every stage,
// answers with daily stats, conversations and notifications. Every v1 row is is_demo.
// { reset: true } clears demo rows first and reloads both.
export default handle(async ({ req, input }) => {
  assertNotLive(req);
  const caller = requireAdmin(await getCaller(req));
  validate(input, { reset: [isBoolean()] });
  const reset = input.reset === true;
  const db = caller.base44.asServiceRole.entities;

  let market = 0;
  const existing = await db.MarketRecord.list("created_date", 1);
  if (reset || existing.length === 0) market = await seedMarket(caller.base44, { reset });

  const cleared = reset ? await resetDemo(db) : null;
  if (!reset && (await countDemoRows(db)) > 0) {
    return { market_rows: market, v1: null, note: "The v1 demo world is already there; pass reset: true to reload it." };
  }
  const v1 = await seedDemoWorld(db);
  return { market_rows: market, cleared, v1 };
});
