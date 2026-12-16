import { allowFields, getById, getUser, isRecordId } from "../../shared/access.ts";
import { marketContext } from "../../shared/market/guard.ts";
import { ApiError, handle } from "../../shared/response.ts";
import { isListed, publicPostingOut } from "../../shared/v1/public-postings.ts";

const MINE = ["uploading", "processing", "checking", "ready", "changes_requested", "approved", "declined", "failed_check", "not_picked"];

// One open posting for anyone, with the brief. viewer says whether the caller is signed
// in and, for a creator, whether they listed this product and their own submission.
// Drafts, closed postings and suspended brands are not_found.
export default handle(async ({ req, input }) => {
  const caller = await getUser(req);
  const data = allowFields(input, ["posting_id"]);
  if (!isRecordId(data.posting_id)) throw new ApiError("not_found", "This job isn't open.");
  const db = caller.base44.asServiceRole.entities;
  const posting = await getById(db.Posting, data.posting_id);
  if (!posting || (posting.is_demo && marketContext(caller, req).isLive)) throw new ApiError("not_found", "This job isn't open.");
  const [brand, product] = await Promise.all([getById(db.Brand, posting.brand_id), getById(db.BrandProduct, posting.product_id)]);
  if (!isListed(posting, brand)) throw new ApiError("not_found", "This job isn't open.");

  const viewer = { signed_in: caller.is_signed_in };
  if (caller.is_signed_in) {
    const [creator] = await db.CreatorProfile.filter({ user_id: caller.user_id });
    if (creator) {
      const owned = (await db.Ownership.filter({ creator_id: creator.id, product_id: posting.product_id }))[0] ?? null;
      viewer.owns_item = !!owned;
      viewer.ownership_id = owned?.id ?? null;
      const mine = (await db.Submission.filter({ posting_id: posting.id, creator_id: creator.id }, "-created_date", 20)).find((s) => MINE.includes(s.status));
      viewer.my_submission = mine ? { id: mine.id, status: mine.status } : null;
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
