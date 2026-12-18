import { allowFields, getUser, isRecordId } from "../../shared/access.ts";
import { creatorForRead } from "../../shared/v1/creator-read.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { handle } from "../../shared/response.ts";
import { missingParts } from "../../shared/v1/creator-profile.ts";
import { listedPostings } from "../../shared/v1/public-read.ts";
import { CREATOR_EVENTS, earningsFor, homeJob, liveItems, nextAction, rankJobs, STAGE_OF } from "../../shared/v1/marketplace.ts";

const STAGES = ["checking", "ready", "changes_requested", "approved", "paid"];

// The one-page creator home: money (expected from Base44, clearing and paid from
// Railway's copy), the next thing to do, jobs by stage, the inbox, and open jobs for
// things the creator owns. Real records only.
// What the creator is owed (Railway's copy) and whether payouts are set up.
function payoutsOf(creator) {
  const e = creator.earnings ?? {};
  return { owed_cents: (e.clearing ?? 0) + (e.available ?? 0), status: creator.payout_status ?? (creator.payouts_ready ? "ready" : "not_set_up") };
}

export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["creator_id"]);
  const { creator, demo } = await creatorForRead(caller, req, data.creator_id);
  const db = caller.base44.asServiceRole.entities;
  const [submissions, rawItems, notes, listed] = await Promise.all([
    db.Submission.filter({ creator_id: creator.id }, "-created_date", 200),
    db.Ownership.filter({ creator_id: creator.id }, "-created_date", 200),
    db.Notification.filter({ user_id: creator.user_id }, "-created_date", 40),
    listedPostings(caller, req),
  ]);
  const items = liveItems(rawItems);

  // Jobs on the home: open submissions with their posting, brand and product.
  const open = submissions.filter((s) => STAGE_OF[s.status]);
  const postingIds = [...new Set(open.map((s) => s.posting_id))].filter(isRecordId);
  const postings = postingIds.length ? await db.Posting.filter({ id: { $in: postingIds } }, undefined, 200) : [];
  const postingBy = new Map(postings.map((p) => [p.id, p]));
  const brandIds = [...new Set(postings.map((p) => p.brand_id))].filter(isRecordId);
  const productIds = [...new Set(postings.map((p) => p.product_id))].filter(isRecordId);
  const [brands, products] = await Promise.all([
    brandIds.length ? db.Brand.filter({ id: { $in: brandIds } }, undefined, 200) : [],
    productIds.length ? db.BrandProduct.filter({ id: { $in: productIds } }, undefined, 200) : [],
  ]);
  const brandBy = new Map(brands.map((b) => [b.id, b]));
  const productBy = new Map(products.map((p) => [p.id, p]));
  const jobs = open
    .filter((s) => postingBy.has(s.posting_id))
    .map((s) => {
      const p = postingBy.get(s.posting_id);
      return homeJob(s, { posting: p, brand: brandBy.get(p.brand_id), product: productBy.get(p.product_id) });
    });
  const jobs_by_stage = Object.fromEntries(STAGES.map((k) => [k, jobs.filter((j) => STAGE_OF[j.status] === k)]));

  const ranked = rankJobs(listed, { items, attributes: creator.attributes ?? [], submissions });
  const forMyItems = ranked.filter((j) => j.owns_item);
  const missing = missingParts(creator, items.length);

  return {
    creator: { first_name: creator.first_name ?? null },
    next_action: nextAction({ jobs, missing, items, forMyItems, payouts: creator.is_demo ? null : payoutsOf(creator) }),
    earnings: { ...earningsFor(submissions, postingBy, creator.earnings, { demo }), test_money: !marketContext(caller, req).isLive },
    jobs_by_stage,
    inbox: notes
      .filter((n) => CREATOR_EVENTS.has(n.event))
      .slice(0, 8)
      .map((n) => ({ id: n.id, event: n.event, title: n.title, body: n.body ?? null, link: n.link ?? null, read: !!n.read_at, created_at: n.created_date })),
    jobs_for_my_items: forMyItems.filter((j) => !j.my_submission).slice(0, 6),
    missing,
  };
});
