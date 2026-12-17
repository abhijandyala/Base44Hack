import { problemsFor } from "../../shared/v1/check-results.ts";
import { allowFields, getById, getUser, isRecordId } from "../../shared/access.ts";
import { DEMO_CREATOR_ID } from "../../shared/v1/creator-read.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { rateLimit } from "../../shared/rate-limit.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { isListed, publicPostingOut } from "../../shared/v1/public-postings.ts";
import { creatorJob, liveItems } from "../../shared/v1/marketplace.ts";

const MINE = ["uploading", "processing", "checking", "ready", "changes_requested", "approved", "declined", "failed_check", "not_picked"];

// One open posting for anyone, with the brief. viewer says whether the caller is signed
// in and, for a creator, whether they listed this product and their own submission.
// Drafts, closed postings and suspended brands are not_found. brand.id lets a creator
// Block the brand; viewer.own (Phase 10) is true for the brand's team (no Report button).
// 120 a minute per user when signed in (the job page re-reads it while a video is
// pending), per IP when signed out.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  await rateLimit(caller, { name: "get_public_posting", limit: 120, windowSeconds: 60 });
  const data = allowFields(input, ["posting_id", "creator_id"]);
  if (!isRecordId(data.posting_id)) throw new ApiError("not_found", "This job isn't open.");
  const db = caller.base44.asServiceRole.entities;
  const posting = await getById(db.Posting, data.posting_id);
  if (!posting || (posting.is_demo && marketContext(caller, req).isLive)) throw new ApiError("not_found", "This job isn't open.");
  const [brand, product] = await Promise.all([getById(db.Brand, posting.brand_id), getById(db.BrandProduct, posting.product_id)]);
  // The localhost demo creator (creator_maya…) reads as that seeded creator off live.
  const demoCreator = typeof data.creator_id === "string" && DEMO_CREATOR_ID.test(data.creator_id) && !marketContext(caller, req).isLive;
  const [creator] = caller.is_signed_in || demoCreator
    ? await db.CreatorProfile.filter(demoCreator ? { user_id: `demo:${data.creator_id}`, is_demo: true } : { user_id: caller.user_id })
    : [];
  const subs = creator ? await db.Submission.filter({ posting_id: posting.id, creator_id: creator.id }, "-created_date", 20) : [];
  // A creator with a video on the job still sees it once it's full or picking.
  const stillMine = subs.some((s) => MINE.includes(s.status)) && posting.status !== "draft" && brand?.status === "active";
  if (!isListed(posting, brand) && !stillMine) throw new ApiError("not_found", "This job isn't open.");

  const viewer = { signed_in: caller.is_signed_in || demoCreator };
  if (caller.is_signed_in) {
    viewer.own = isRecordId(posting.brand_id) && (await db.BrandMember.filter({ brand_id: posting.brand_id, user_id: caller.user_id, status: "active" }, "-created_date", 1)).length > 0;
  }
  if (caller.is_signed_in || demoCreator) {
    if (creator) {
      const items = await db.Ownership.filter({ creator_id: creator.id }, "-created_date", 200);
      const job = creatorJob({ posting, brand, product }, { items: liveItems(items), attributes: creator.attributes ?? [], submissions: [] });
      viewer.owns_item = job.owns_item;
      viewer.ownership_id = job.ownership_id;
      viewer.proof = job.proof;
      viewer.match = job.match;
      viewer.match_rules = job.match_rules;
      const mine = subs.find((s) => MINE.includes(s.status));
      viewer.my_submission = mine ? { id: mine.id, status: mine.status, attempt: mine.attempt ?? 1, ...(mine.status === "failed_check" ? { problems: problemsFor(mine.check) } : {}) } : null;
    }
  }
  const out = publicPostingOut(posting, { brand, product });
  return {
    posting: out,
    brand: out.brand,
    product: product ? { title: product.title, image_url: product.image_url ?? null, url: product.url ?? null } : null,
    spots_left: out.spots_left,
    viewer,
  };
});
