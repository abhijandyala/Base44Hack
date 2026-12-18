import { allowFields, getUser } from "../../shared/access.ts";
import { callRailway } from "../../shared/railway.ts";
import { handle } from "../../shared/response.ts";
import { brandForRead } from "../../shared/v1/brand-read.ts";
import { railwayMoneyError } from "../../shared/v1/wallet.ts";
import { aboutPostings, aboutSubmissions } from "../../shared/v1/money-read.ts";
import { marketContext } from "../../shared/market/guard.ts";

// A brand's wallet (Phase 8 card 2): money available, money set aside per posting, recent
// money movements, top-ups still on their way, and which ways to add money work here
// (stripe: bank or card; simulated: test money; unavailable: none). Read from Railway's
// ledger each time, with the posting or video each movement was about (card 5), paged by
// `cursor`. Any team member can read it; demo brands (localhost and staging) too.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["brand_id", "cursor"]);
  const { brand, demo } = await brandForRead(caller, req, data.brand_id);
  let answer;
  try {
    answer = await callRailway("/v1/wallet", { brand_id: brand.id, ...(typeof data.cursor === "string" ? { cursor: data.cursor } : {}) });
  } catch (error) {
    throw railwayMoneyError(error, "get_wallet");
  }
  const w = answer?.data ?? answer;
  // What each movement was about: a posting (set aside, returned) or a video (approved).
  const db = caller.base44.asServiceRole.entities;
  const subs = await aboutSubmissions(db, w.transactions.filter((t) => t.ref?.type === "submission").map((t) => t.ref.id));
  const posts = await aboutPostings(db, [...w.transactions.filter((t) => t.ref?.type === "posting").map((t) => t.ref.id), ...w.by_posting.map((p) => p.posting_id)]);
  const about = (t) => (t.ref?.type === "submission" ? subs.get(t.ref.id) : t.ref?.type === "posting" ? posts.get(t.ref.id) : null) ?? null;
  const role = demo ? null : (await caller.base44.asServiceRole.entities.BrandMember.filter({ brand_id: brand.id, user_id: caller.user_id, status: "active" }))[0]?.role ?? null;
  return {
    brand: { id: brand.id, name: brand.name },
    available_cents: w.available_cents,
    reserved_cents: w.reserved_cents,
    by_posting: w.by_posting.map((p) => ({ ...p, ...(posts.get(p.posting_id) ?? {}) })),
    transactions: w.transactions.map((t) => ({ ...t, about: about(t) })),
    next_cursor: w.next_cursor ?? null,
    pending_topups: w.pending_topups,
    mode: w.mode,
    methods: w.mode === "simulated" && !demo ? ["test"] : demo ? [] : w.methods,
    limits: w.limits,
    test_money: w.mode === "simulated" || !marketContext(caller, req).isLive,
    can_add_money: !demo && (role === "admin" || role === "owner"),
    // Pilot allowlist (Phase 10): card and bank top-ups need a founder's approval.
    money_approved: !!brand.money_approved,
    demo: Boolean(demo),
  };
});
