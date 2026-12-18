import { allowFields, getUser } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { callRailway, RailwayCallError } from "../../shared/railway.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { creatorForRead } from "../../shared/v1/creator-read.ts";
import { earningsFor } from "../../shared/v1/marketplace.ts";
import { aboutPostings, aboutSubmissions } from "../../shared/v1/money-read.ts";

// A creator's earnings and payouts (Phase 8 card 5). Clearing, available, on its way and
// paid come from Railway's ledger; expected (videos still with the brand) from Base44.
// The next payout is only promised when payouts are set up. Demo creators (localhost and
// staging) show their seeded numbers and no ledger.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["creator_id", "cursor"]);
  const { creator, demo } = await creatorForRead(caller, req, data.creator_id);
  const db = caller.base44.asServiceRole.entities;
  const live = marketContext(caller, req).isLive;
  const submissions = await db.Submission.filter({ creator_id: creator.id }, "-created_date", 200);
  const postings = await aboutPostings(db, submissions.map((s) => s.posting_id));
  const rawPostings = postings.size ? await db.Posting.filter({ id: { $in: [...postings.keys()] } }, undefined, 200) : [];
  const postingBy = new Map(rawPostings.map((p) => [p.id, p]));
  const waiting = submissions
    .filter((s) => ["processing", "checking", "ready", "changes_requested"].includes(s.status))
    .map((s) => ({ submission_id: s.id, status: s.status, price_cents: s.price_cents ?? postingBy.get(s.posting_id)?.price_cents ?? 0, ...(postings.get(s.posting_id) ?? {}) }));

  if (demo) {
    const band = earningsFor(submissions, postingBy, creator.earnings, { demo: true });
    const approved = submissions.filter((s) => s.status === "approved");
    return {
      demo: true, test_money: true, mode: "simulated", payout_status: "not_set_up",
      expected_cents: band.expected, clearing_cents: 0, available_cents: 0, in_transit_cents: 0, paid_cents: band.paid,
      next_payout: null, waiting,
      items: approved.map((s) => ({ submission_id: s.id, price_cents: s.price_cents ?? 0, state: "paid", approved_at: s.decided_at ?? s.updated_date ?? null, clears_at: null, ...(postings.get(s.posting_id) ?? {}) })),
      next_cursor: null, payouts: [],
    };
  }

  let answer;
  try {
    answer = await callRailway(`/v1/creators/${creator.id}/earnings`, typeof data.cursor === "string" ? { cursor: data.cursor } : {});
  } catch (error) {
    if (error instanceof RailwayCallError) {
      console.warn("get_earnings: Railway answered", error.status, error.reason ?? "");
      throw new ApiError("temporary_failure", "Earnings aren't available right now. Try again.", { reason: error.reason ?? "railway_error" });
    }
    if (error instanceof Error && error.message.endsWith("is not set")) throw new ApiError("temporary_failure", "Payouts aren't set up here yet.", { reason: "railway_not_connected" });
    throw error;
  }
  const e = answer?.data ?? answer;
  const about = await aboutSubmissions(db, e.items.map((i) => i.submission_id));
  const band = earningsFor(submissions, postingBy, null);
  return {
    demo: false,
    test_money: e.mode === "simulated" || !live,
    mode: e.mode,
    payout_status: e.payout_status,
    expected_cents: band.expected,
    clearing_cents: e.clearing_cents,
    available_cents: e.available_cents,
    in_transit_cents: e.in_transit_cents,
    paid_cents: e.paid_cents,
    next_payout: e.next_payout,
    waiting,
    items: e.items.map((i) => ({ ...i, ...(about.get(i.submission_id) ?? {}) })),
    next_cursor: e.next_cursor,
    payouts: e.payouts,
  };
});
