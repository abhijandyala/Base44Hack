// My jobs (Phase 7 card 1): the creator's latest video on each job, by tab.
//   active   → still moving: uploading … ready, a change asked for, or a failed check to retry
//   approved → the brand picked it
//   closed   → declined, not picked, withdrawn or the upload expired
import { isRecordId } from "../access.ts";
import { homeJob } from "./marketplace.ts";

export const TAB_OF = {
  uploading: "active",
  processing: "active",
  checking: "active",
  ready: "active",
  changes_requested: "active",
  failed_check: "active",
  approved: "approved",
  declined: "closed",
  not_picked: "closed",
  withdrawn: "closed",
  upload_expired: "closed",
};
export const TABS = ["active", "approved", "closed"];
export const PAGE = 30;

// The newest attempt per posting (submissions come newest first).
export function latestPerPosting(submissions) {
  const seen = new Map();
  for (const s of submissions) if (!seen.has(s.posting_id) && TAB_OF[s.status]) seen.set(s.posting_id, s);
  return [...seen.values()];
}

export async function myJobs(db, creator, { tab = "active", cursor = 0 } = {}) {
  const subs = await db.Submission.filter({ creator_id: creator.id }, "-created_date", 500);
  const latest = latestPerPosting(subs);
  const counts = Object.fromEntries(TABS.map((t) => [t, latest.filter((s) => TAB_OF[s.status] === t).length]));
  const page = latest.filter((s) => TAB_OF[s.status] === tab).slice(cursor, cursor + PAGE);
  const ids = (list, key) => [...new Set(list.map((x) => x[key]))].filter(isRecordId);
  const postingIds = ids(page, "posting_id");
  const postings = postingIds.length ? await db.Posting.filter({ id: { $in: postingIds } }, undefined, PAGE) : [];
  const postingBy = new Map(postings.map((p) => [p.id, p]));
  const brandIds = ids(postings, "brand_id");
  const productIds = ids(postings, "product_id");
  const [brands, products] = await Promise.all([
    brandIds.length ? db.Brand.filter({ id: { $in: brandIds } }, undefined, PAGE) : [],
    productIds.length ? db.BrandProduct.filter({ id: { $in: productIds } }, undefined, PAGE) : [],
  ]);
  const brandBy = new Map(brands.map((b) => [b.id, b]));
  const productBy = new Map(products.map((p) => [p.id, p]));
  const items = page
    .filter((s) => postingBy.has(s.posting_id))
    .map((s) => {
      const p = postingBy.get(s.posting_id);
      return {
        ...homeJob(s, { posting: p, brand: brandBy.get(p.brand_id), product: productBy.get(p.product_id) }),
        attempt: s.attempt ?? 1,
        posting_status: p.status,
        deadline_at: p.deadline_at ?? null,
        decided_at: s.decided_at ?? null,
      };
    });
  const next = cursor + PAGE;
  const total = counts[tab] ?? 0;
  return { tab, counts, items, next_cursor: next < total ? String(next) : null };
}
